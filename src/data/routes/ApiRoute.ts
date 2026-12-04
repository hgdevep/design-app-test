export enum ApiRoute {
  Projects = '/projects',
}

export class ApiRoutes {
  static project(id: string): string { return `${ApiRoute.Projects}/${id}` }
}
