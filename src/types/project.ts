export interface Project {
  projectId: string;
  name: string;
  address?: string;
  status: "active" | "archived";
  color: string;   // hex, e.g. "#1a56db"
  createdAt: string;
  updatedAt: string;
}
