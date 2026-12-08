import type { ReactNode } from "react";
import { OrientationProvider } from "@/features/degrees/orientation-session";
import { DegreesNavigation } from "@/features/degrees/degrees-navigation";
import styles from "@/features/degrees/degrees.module.css";
export default function DegreesLayout({ children }: { children: ReactNode }) {
  return <OrientationProvider><main className={`${styles.surface} bg-textured-degree min-h-screen px-5 py-8 md:px-9 md:py-12`}><div className="mx-auto max-w-7xl space-y-8"><DegreesNavigation />{children}</div></main></OrientationProvider>;
}
