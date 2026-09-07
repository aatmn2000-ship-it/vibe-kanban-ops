"""Local JSON store + the RunStore port.

Layout under the ops directory::

    .ops/
      projects/<id>.json
      tasks/<id>.json
      runs/RUN-000001.json
      policy.json (written by `ops init`)

Counters keep IDs sequential and reproducible (rule 9). The directory is
gitignored — orchestration state is not code (rule 13).
"""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from ..core.models import AgentSpec, Project, Run, Task, utcnow


class RunStore(Protocol):
    def create_run(self, *, task: Task, agent: AgentSpec) -> Run: ...

    def save_run(self, run: Run) -> None: ...

    def get_run(self, run_id: str) -> Run | None: ...

    def list_runs(self) -> list[Run]: ...


class LocalStore:
    def __init__(self, root: Path) -> None:
        self.root = Path(root)
        self.projects_dir = self.root / "projects"
        self.tasks_dir = self.root / "tasks"
        self.runs_dir = self.root / "runs"

    def ensure(self) -> None:
        self.projects_dir.mkdir(parents=True, exist_ok=True)
        self.tasks_dir.mkdir(parents=True, exist_ok=True)
        self.runs_dir.mkdir(parents=True, exist_ok=True)

    # -- ids ----------------------------------------------------------------
    def _next_id(self, counter_name: str, prefix: str) -> str:
        counter = self.root / counter_name
        try:
            n = int(counter.read_text(encoding="utf-8").strip())
        except (FileNotFoundError, ValueError):
            n = 0
        n += 1
        counter.write_text(str(n), encoding="utf-8")
        return f"{prefix}{n:06d}"

    def next_project_id(self) -> str:
        return self._next_id(".project-counter", "proj-")

    def next_task_id(self) -> str:
        return self._next_id(".task-counter", "task-")

    def next_run_id(self) -> str:
        return self._next_id(".run-counter", "RUN-")

    # -- projects -----------------------------------------------------------
    def save_project(self, project: Project) -> None:
        self.ensure()
        (self.projects_dir / f"{project.id}.json").write_text(
            project.model_dump_json(indent=2), encoding="utf-8"
        )

    def get_project(self, project_id: str) -> Project | None:
        path = self.projects_dir / f"{project_id}.json"
        if not path.exists():
            return None
        return Project.model_validate_json(path.read_text(encoding="utf-8"))

    def list_projects(self) -> list[Project]:
        return [
            Project.model_validate_json(p.read_text(encoding="utf-8"))
            for p in sorted(self.projects_dir.glob("*.json"))
        ]

    # -- tasks --------------------------------------------------------------
    def save_task(self, task: Task) -> None:
        self.ensure()
        (self.tasks_dir / f"{task.id}.json").write_text(
            task.model_dump_json(indent=2), encoding="utf-8"
        )

    def get_task(self, task_id: str) -> Task | None:
        path = self.tasks_dir / f"{task_id}.json"
        return Task.model_validate_json(path.read_text(encoding="utf-8")) if path.exists() else None

    def list_tasks(self) -> list[Task]:
        return [
            Task.model_validate_json(p.read_text(encoding="utf-8"))
            for p in sorted(self.tasks_dir.glob("*.json"))
        ]

    # -- runs ---------------------------------------------------------------
    def create_run(self, *, task: Task, agent: AgentSpec) -> Run:
        return Run(id=self.next_run_id(), task_id=task.id, agent_id=agent.id, risk=task.risk)

    def save_run(self, run: Run) -> None:
        self.ensure()
        run.updated_at = utcnow()
        (self.runs_dir / f"{run.id}.json").write_text(
            run.model_dump_json(indent=2), encoding="utf-8"
        )

    def get_run(self, run_id: str) -> Run | None:
        path = self.runs_dir / f"{run_id}.json"
        if not path.exists():
            return None
        return Run.model_validate_json(path.read_text(encoding="utf-8"))

    def list_runs(self) -> list[Run]:
        return [
            Run.model_validate_json(p.read_text(encoding="utf-8"))
            for p in sorted(self.runs_dir.glob("*.json"))
        ]
