declare module "*.css?raw" {
  const text: string;
  export default text;
}
declare module "*.css";

interface ImportMeta {
  glob: (pattern: string) => Record<string, () => Promise<unknown>>;
}
