declare module '@turbowarp/packager' {
  export interface LoadedProject {
    title?: string;
    type?: string;
  }

  export interface PackageResult {
    data: Uint8Array;
    filename: string;
    mimeType?: string;
  }

  export class Packager {
    project: LoadedProject | unknown;
    options: Record<string, any>;
    package(): Promise<PackageResult>;
  }

  export function loadProject(
    data: Buffer | ArrayBuffer | Uint8Array | string
  ): Promise<LoadedProject>;

  const defaultExport: {
    Packager: typeof Packager;
    loadProject: typeof loadProject;
  };
  export default defaultExport;
}
