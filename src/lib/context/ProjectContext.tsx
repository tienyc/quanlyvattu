"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { Project } from "@/types/project";

const LOCAL_KEY = "activeProjectId";
const DEFAULT_PROJECT_ID = "nha-quan-7";

interface ProjectContextValue {
  activeProjectId: string;
  activeProject: Project | null;
  projects: Project[];
  isLoading: boolean;
  switchProject: (projectId: string) => void;
  refreshProjects: () => Promise<void>;
}

const ProjectContext = createContext<ProjectContextValue>({
  activeProjectId: DEFAULT_PROJECT_ID,
  activeProject: null,
  projects: [],
  isLoading: true,
  switchProject: () => {},
  refreshProjects: async () => {},
});

export function useProject() {
  return useContext(ProjectContext);
}

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>(DEFAULT_PROJECT_ID);
  const [isLoading, setIsLoading] = useState(true);

  async function loadProjects() {
    try {
      const { getProjects, runMigrationIfNeeded } = await import("@/lib/services/projectService");
      await runMigrationIfNeeded();
      const list = await getProjects();
      setProjects(list);

      // Khôi phục project đang active từ localStorage
      const stored = typeof window !== "undefined" ? localStorage.getItem(LOCAL_KEY) : null;
      const validId = list.find((p) => p.projectId === stored) ? stored! : (list[0]?.projectId ?? DEFAULT_PROJECT_ID);
      setActiveProjectId(validId);
    } catch (err) {
      console.error("ProjectContext: failed to load projects", err);
      // Fallback: dùng default project, không crash app
      setActiveProjectId(DEFAULT_PROJECT_ID);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchProject(projectId: string) {
    setActiveProjectId(projectId);
    if (typeof window !== "undefined") {
      localStorage.setItem(LOCAL_KEY, projectId);
    }
  }

  const activeProject = projects.find((p) => p.projectId === activeProjectId) ?? null;

  return (
    <ProjectContext.Provider
      value={{
        activeProjectId,
        activeProject,
        projects,
        isLoading,
        switchProject,
        refreshProjects: loadProjects,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}
