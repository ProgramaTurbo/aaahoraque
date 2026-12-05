import test from "node:test";
import assert from "node:assert/strict";
import { deleteBefore2020 } from "./lib/degree-kpi-retention.mjs";

const id=(n)=>`00000000-0000-0000-0000-${String(n).padStart(12,"0")}`;
const cohorts=[1,2,3].map((n)=>({id:id(n),runId:id(10),offeringId:id(20+n),entryYear:2017}));
const counts={cohorts:3,students:3,enrollments:3,employment:3,snapshots:3,publicationsToRemove:0};
const manifest={kind:"degree-kpi-before-2020-v1",beforeYear:2020,cohorts,counts};

// Transactional fake: persist only on success, including the audit used for resumption.
function database() {
  let state={rows:structuredClone(cohorts),config:{},deletes:0};
  const db={failAt:2,linked:false,version:"academic-trajectories-v1",commits:0};
  db.state=()=>state;
  db.begin=async(callback)=>{
    const draft=structuredClone(state);
    const tx=async(strings,...args)=>{
      const sql=strings.join("?").replace(/\s+/g," ").trim();
      if(sql.startsWith("SELECT id,config_json")) return [{id:id(10),config_json:draft.config}];
      if(sql.startsWith("SELECT c.id")) return draft.rows.filter((c)=>args[0].includes(c.id)).map((c)=>({
        id:c.id,simulation_run_id:c.runId,offering_id:c.offeringId,entry_year:c.entryYear,
        data_source:"synthetic",generator_version:db.version,
      }));
      if(sql.startsWith("SELECT (SELECT count")) {
        const n=draft.rows.filter((c)=>args[0].includes(c.id)).length;
        return [{cohorts:n,students:n,enrollments:n,employment:n,snapshots:n,publicationsToRemove:0}];
      }
      if(sql.startsWith("SELECT current_setting")) return [{nested:"on",merge:"on",memory:"4MB"}];
      if(sql.startsWith("SELECT set_config")) return [];
      if(sql.startsWith("SELECT EXISTS")) return [{present:db.linked}];
      if(sql.startsWith("DELETE FROM student_enrollments")) {
        draft.deletes++;
        if(draft.deletes===db.failAt) throw new Error("connection interrupted");
      }
      if(sql.startsWith("DELETE FROM synthetic_cohorts")) draft.rows=draft.rows.filter((c)=>!args[0].includes(c.id));
      if(sql.startsWith("DELETE")) return [];
      if(sql.startsWith("UPDATE simulation_runs")) {draft.config=args[0];return [];}
      throw new Error("Unexpected SQL: "+sql);
    };
    tx.array=(value)=>value;tx.json=(value)=>value;
    const result=await callback(tx);
    state=draft;db.commits++;
    return result;
  };
  return db;
}

test("a failed batch rolls back; previous commits survive and the same manifest resumes",async()=>{
  const db=database(),events=[];
  await assert.rejects(deleteBefore2020(db,manifest,(e)=>events.push(e),{batchSize:1}),/interrupted/);
  assert.equal(db.commits,1);
  assert.deepEqual(db.state().rows.map((c)=>c.id),[id(2),id(3)]);
  assert.equal(db.state().config.retention.deletedCohorts.length,1);
  assert.equal(events.filter((e)=>e.status==="committed").length,1);
  db.failAt=Infinity;
  const result=await deleteBefore2020(db,manifest,()=>{},{batchSize:2});
  assert.equal(result.skippedCohorts,1);
  assert.equal(result.counts.cohorts,2);
  assert.equal(db.state().rows.length,0);
  assert.equal(db.state().config.retention.deletedCohorts.length,3);
  const again=await deleteBefore2020(db,manifest);
  assert.equal(again.counts.cohorts,0);
  assert.equal(again.skippedCohorts,3);
});
test("absence without audit, foreign generators and subject results are refused",async()=>{
  const missing=database();missing.state().rows.shift();
  await assert.rejects(deleteBefore2020(missing,manifest),/sin registro/);
  const foreign=database();foreign.version="other-module";
  await assert.rejects(deleteBefore2020(foreign,manifest),/han cambiado/);
  const linked=database();linked.linked=true;
  await assert.rejects(deleteBefore2020(linked,manifest),/asignatura/);
  for(const db of [missing,foreign,linked]) assert.equal(db.commits,0);
});
test("protected years and invalid batch sizes cannot start a transaction",async()=>{
  for(const batchSize of [0,-1,101,1.5,NaN]) {
    const db=database();
    await assert.rejects(deleteBefore2020(db,manifest,()=>{},{batchSize}),/batch-size/);
    assert.equal(db.commits,0);
  }
  const db=database();
  await assert.rejects(deleteBefore2020(db,{...manifest,cohorts:[{...cohorts[0],entryYear:2020}]}),/no válido/);
  assert.equal(db.commits,0);
});

test("changed cohort identity and counts outside the manifest abort the batch",async()=>{
  const changed=database();changed.state().rows[0].offeringId=id(999);
  await assert.rejects(deleteBefore2020(changed,manifest),/han cambiado/);
  const oversized=database();
  await assert.rejects(deleteBefore2020(oversized,{...manifest,counts:{...counts,students:0}}),/exceden/);
  assert.equal(changed.commits,0);
  assert.equal(oversized.commits,0);
});
