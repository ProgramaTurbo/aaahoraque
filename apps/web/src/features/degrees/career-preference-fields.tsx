"use client";
import type { Dispatch, SetStateAction } from "react";
import { regions, requirementLabels, type OrientationProfile, type DataStatus, type RequirementLevel } from "./orientation-profile";
import { mobilityLabels, feasibilityLabels, conditionLabels } from "./orientation-profile-view";
import { degreeField, degreeInset } from "./styles";
const field = degreeField;
const emptyLocation = { preferred: [], acceptable: [], unavailable: [], moving: "unknown", commuting: "unknown" } as const;
export function CareerPreferenceFields({ profile, onChange: setProfile, section }: {
  profile: OrientationProfile; onChange: Dispatch<SetStateAction<OrientationProfile>>; section: 3 | 4 | 5;
}) {
  const region = profile.origin_region || Object.keys(regions).find((name) => regions[name].includes(profile.origin_province ?? "")
    || (profile.allowed_provinces.length > 0 && JSON.stringify(regions[name]) === JSON.stringify(profile.allowed_provinces))) || "";
  const location = profile.locationPreferences ?? { ...emptyLocation, preferred: [], acceptable: [], unavailable: [] };
  function change<K extends keyof OrientationProfile>(key: K, value: OrientationProfile[K]) { setProfile(current => ({ ...current, [key]: value, ...(key === "budget" ? { budget_period: "monthly" as const } : {}) })); }
  function updateAcademicStatus(key: keyof NonNullable<OrientationProfile["academicStatus"]>, status: DataStatus) {
    setProfile((current) => {
      const statusValues = current.academicStatus ?? { access_grade: "unknown", admission_grade: "unknown", previous_studies: "unknown", subjects: "unknown" };
      return { ...current, [key]: status === "unknown" ? key.endsWith("grade") ? null : "" : current[key],
        academicStatus: { ...statusValues, [key]: status } };
    });
  }
  function requirement(key: "budget" | "institution" | "modality" | "duration", value: RequirementLevel) {
    setProfile((current) => ({
      ...current, requirements: { ...current.requirements, [key]: value },
      ...(key === "budget" ? { budget_strict: value === "mandatory" } : {}),
      ...(key === "modality" ? { modality_strict: value === "mandatory", ...(value === "none" ? { modality: "unknown" as const } : {}) } : {}),
      ...(key === "institution" && value === "none" ? { institution: "either" as const } : {}),
      ...(key === "duration" && value === "none" ? { max_years: null } : {}),
    }));
  }
  function statusControl(key: keyof NonNullable<OrientationProfile["academicStatus"]>) {
    return <label className="block text-sm">Estado de este dato<select className={field} value={profile.academicStatus?.[key] ?? "unknown"}
      onChange={(event) => updateAcademicStatus(key, event.target.value as DataStatus)}>
      <option value="unknown">Desconocido</option><option value="estimated">Estimado</option><option value="confirmed">Confirmado por el estudiante</option>
    </select></label>;
  }
  return <>
    {section === 3 && <div className="space-y-5">
      <label className="block">Vía de acceso<select className={field} value={profile.access_route} onChange={(event) => change("access_route", event.target.value as OrientationProfile["access_route"])}>
        <option value="unknown">No lo sé</option><option value="bachillerato">Bachillerato</option><option value="fp_superior">FP superior</option><option value="other">Otra vía</option>
      </select></label>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2"><label>Modalidad de Bachillerato, ciclo de FP o estudios previos<input className={field} maxLength={200}
          value={profile.previous_studies} onChange={(event) => {
            change("previous_studies", event.target.value);
            if (!event.target.value) updateAcademicStatus("previous_studies", "unknown");
            else if (!profile.academicStatus || profile.academicStatus.previous_studies === "unknown") updateAcademicStatus("previous_studies", "confirmed");
          }} /></label>{statusControl("previous_studies")}</div>
        <div className="space-y-2"><label>Asignaturas cursadas y notas<textarea className={field} maxLength={2000} value={profile.subjects}
          onChange={(event) => {
            change("subjects", event.target.value);
            if (!event.target.value) updateAcademicStatus("subjects", "unknown");
            else if (!profile.academicStatus || profile.academicStatus.subjects === "unknown") updateAcademicStatus("subjects", "confirmed");
          }} /></label>{statusControl("subjects")}</div>
        {([["access_grade", "Nota de acceso (0–10)", 10], ["admission_grade", "Nota de admisión (0–14)", 14]] as const).map(([key, label, maximum]) =>
          <div key={key} className="space-y-2"><label>{label}<input type="number" min={0} max={maximum} step="0.01" className={field} placeholder="No lo sé" value={profile[key] ?? ""}
            onChange={(event) => {
              change(key, event.target.value === "" ? null : Number(event.target.value));
              updateAcademicStatus(key, event.target.value === "" ? "unknown" : profile.academicStatus?.[key] === "confirmed" ? "confirmed" : "estimated");
            }} /></label>{statusControl(key)}</div>)}
      </div>
      <p className="text-sm">Las notas se conservan para estudiar la viabilidad académica en futuras versiones. La afinidad vocacional usa tus intereses declarados.</p>
    </div>}
    {section === 4 && <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <label>Comunidad de origen<select className={field} value={region} onChange={(event) => {
          change("origin_region", event.target.value); change("origin_province", null); change("allowed_provinces", regions[event.target.value] ?? []);
        }}><option value="">No lo sé / fuera de España</option>{Object.keys(regions).map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>Provincia de origen<select className={field} value={profile.origin_province ?? ""} onChange={(event) => change("origin_province", event.target.value || null)}>
          <option value="">No lo sé</option>{(regions[region] ?? []).map((name) => <option key={name}>{name}</option>)}</select></label>
      </div>
      <label className="block">¿Dónde podrías estudiar?<select className={field} value={profile.mobility} onChange={(event) => {
        change("mobility", event.target.value as OrientationProfile["mobility"]); change("allowed_provinces", regions[region] ?? []);
      }}>{Object.entries(mobilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <div className="grid gap-4 md:grid-cols-2">{(["moving", "commuting"] as const).map((key) => <label key={key}>{key === "moving" ? "Mudarte" : "Desplazarte habitualmente"}
        <select className={field} value={location[key]} onChange={(event) => change("locationPreferences", { ...location, [key]: event.target.value as typeof location[typeof key] })}>
          {Object.entries(feasibilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>)}</div>
      <details className={`${degreeInset} space-y-4`}>
        <summary className="cursor-pointer font-semibold">Añadir provincias preferidas, aceptables o imposibles</summary>
        <p className="text-sm">Estas ubicaciones adicionales completan tu perfil. La movilidad elegida arriba es la que utiliza el ranking actual.</p>
        <div className="grid gap-4 md:grid-cols-3">{([["preferred", "Preferidas"], ["acceptable", "Aceptables"], ["unavailable", "Imposibles"]] as const).map(([key, label]) =>
          <label key={key}>{label}<select multiple size={5} className={field} value={location[key]} onChange={(event) => change("locationPreferences", {
            ...location, [key]: Array.from(event.target.selectedOptions, (option) => option.value),
          })}>{Object.values(regions).flat().map((name) => <option key={name}>{name}</option>)}</select></label>)}</div>
      </details>
      <label className="block">Condiciones de desplazamiento o mudanza<input className={field} maxLength={150} value={profile.distance} onChange={(event) => change("distance", event.target.value)} /></label>
    </div>}
    {section === 5 && <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label>Presupuesto mensual total (€)<input type="number" min={0} max={1000000} step="0.01" className={field} value={profile.budget ?? ""} onChange={(event) => change("budget", event.target.value === "" ? null : Number(event.target.value))} /></label>
        <label>Tipo de universidad<select className={field} value={profile.institution} onChange={(event) => change("institution", event.target.value as OrientationProfile["institution"])}>
          <option value="unknown">No lo sé</option><option value="either">Sin preferencia</option><option value="public">Pública</option><option value="private">Privada</option>
        </select></label>
        <label>Modalidad<select className={field} value={profile.modality} onChange={(event) => change("modality", event.target.value as OrientationProfile["modality"])}>
          <option value="unknown">Sin preferencia / no lo sé</option><option value="on_site">Presencial</option><option value="online">Online</option><option value="hybrid">Híbrida</option>
        </select></label>
        <label>Duración máxima (años)<input type="number" min={1} max={10} className={field} value={profile.max_years ?? ""} onChange={(event) => change("max_years", event.target.value === "" ? null : Number(event.target.value))} /></label>
      </div>
      <fieldset className="space-y-4"><legend className="font-semibold">Cómo de importante es cada condición</legend>
        <div className="grid gap-4 md:grid-cols-2">{(["budget", "institution", "modality", "duration"] as const).map((key) =>
          <label key={key}>{conditionLabels[key]}<select className={field}
            value={profile.requirements?.[key] ?? (key === "budget" && profile.budget_strict || key === "modality" && profile.modality_strict ? "mandatory" : "flexible")}
            onChange={(event) => requirement(key, event.target.value as RequirementLevel)}>
            {Object.entries(requirementLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>)}</div>
      </fieldset>
      <p className="text-sm">Las condiciones de presupuesto, tipo de universidad y duración quedan pendientes de verificar. Para modalidad, «obligatoria» actúa como restricción. Los pesos siguientes determinan la importancia en el ranking.</p>
      <fieldset className="space-y-4"><legend className="font-semibold">Pesos del ranking</legend>
        {[["interests", "Intereses"], ["location", "Ubicación"], ["modality", "Modalidad"]].map(([key, label]) => <label key={key} className="block">{label} · {profile.priorities[key]} / 5
          <input type="range" min={0} max={5} value={profile.priorities[key]} onChange={(event) => change("priorities", { ...profile.priorities, [key]: Number(event.target.value) })} className="ml-4 accent-degree align-middle" />
        </label>)}
      </fieldset>
    </div>}
  </>;
}
