export type Signal = { name: string; pattern: RegExp };

export const methods: Signal[] = [
  { name: "Prácticas", pattern: /práctic/iu }, { name: "Proyectos", pattern: /proyecto/iu },
  { name: "Trabajo en equipo", pattern: /en (grupo|equipo)/iu }, { name: "Evaluación continua", pattern: /evaluación continua/iu },
];
export const topics: Signal[] = [
  { name: "Datos e IA", pattern: /bases de datos|minería de datos|almacenes de datos|aprendizaje automático|redes neuronales|inteligencia artificial|machine learning/iu },
  { name: "Software", pattern: /ingeniería del software|arquitectura de software|pruebas de software|desarrollo de aplicaciones/iu },
  { name: "Sistemas y redes", pattern: /redes de computadores|sistemas distribuidos|sistemas operativos|infraestructura|cloud computing/iu },
  { name: "Ciberseguridad", pattern: /ciberseguridad|criptografía|seguridad informática|seguridad de redes/iu },
  { name: "Gráficos e interacción", pattern: /gráficos por computador|realidad virtual|interacción persona|visión por computador/iu },
];
export const technologies = ["Python", "Java", "JavaScript", "SQL", "Docker", "Linux", "Git", "PostgreSQL", "React", "Kubernetes", "MATLAB", "OpenGL", "TensorFlow"]
  .map((name): Signal => ({ name, pattern: new RegExp(`\\b${name}\\b`, "iu") }));
