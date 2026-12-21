declare module "virtual:portfolio" {
  export const records: Record<string, import("./content").Entry>;
  export const mediaFiles: Record<string, string>;
}
