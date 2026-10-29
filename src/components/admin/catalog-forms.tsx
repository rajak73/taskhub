import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { deletePlatformAction, deleteProjectAction, savePlatformAction, saveProjectAction, saveTaskAction } from "@/server/actions/admin";
import { projectStatusEnum, type Platform, type Project, type Task } from "@/server/db/schema";
import { humanize } from "@/lib/format";

/**
 * Create/edit forms for the catalog. Each one handles both "new" (no
 * defaults) and "edit" (pass the row) so there is one form per entity.
 */

export function PlatformForm({ platform }: { platform?: Platform }) {
  return (
    <ActionForm action={savePlatformAction} className="space-y-4">
      {platform && <input type="hidden" name="id" value={platform.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="name" label="Name" defaultValue={platform?.name} required />
        <Input name="slug" label="URL slug" hint="Leave empty to generate from name." defaultValue={platform?.slug} />
      </div>
      <Textarea name="description" label="Description" rows={3} defaultValue={platform?.description} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="websiteUrl" label="Website" placeholder="https://" defaultValue={platform?.websiteUrl ?? ""} />
        <Input name="sortOrder" type="number" label="Sort order" hint="Lower shows first." defaultValue={platform?.sortOrder ?? 0} />
      </div>
      <Checkbox name="isActive" label="Visible to members" defaultChecked={platform?.isActive ?? true} />
      <SubmitButton>{platform ? "Save platform" : "Create platform"}</SubmitButton>
    </ActionForm>
  );
}

export function ProjectForm({ platformId, project }: { platformId: string; project?: Project }) {
  return (
    <ActionForm action={saveProjectAction} className="space-y-4">
      {project && <input type="hidden" name="id" value={project.id} />}
      <input type="hidden" name="platformId" value={platformId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="name" label="Project name" defaultValue={project?.name} required />
        <Input name="slug" label="URL slug" hint="Leave empty to generate from name." defaultValue={project?.slug} />
      </div>
      <Textarea name="description" label="Description" rows={3} defaultValue={project?.description} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          name="status"
          label="Status"
          hint="Shown to members and used by the assistant."
          defaultValue={project?.status ?? "LIVE"}
          options={projectStatusEnum.enumValues.map((v) => ({ value: v, label: humanize(v) }))}
        />
        <Input name="sortOrder" type="number" label="Sort order" defaultValue={project?.sortOrder ?? 0} />
      </div>
      <Input
        name="priceRupees"
        type="number"
        min={0}
        step="0.01"
        label="Price per task (₹)"
        hint="0 = Free. Prices only show when Payments are ON (Settings)."
        defaultValue={project ? project.pricePerTaskPaise / 100 : 0}
        wrapperClassName="max-w-48"
      />
      <Checkbox name="isActive" label="Visible to members" defaultChecked={project?.isActive ?? true} />
      <SubmitButton>{project ? "Save project" : "Create project"}</SubmitButton>
    </ActionForm>
  );
}

export function TaskForm({ projectId, task }: { projectId: string; task?: Task }) {
  return (
    <ActionForm action={saveTaskAction} className="space-y-4">
      {task && <input type="hidden" name="id" value={task.id} />}
      <input type="hidden" name="projectId" value={projectId} />
      <Input name="title" label="Title" defaultValue={task?.title} required />
      <Input name="summary" label="Short summary" hint="One line shown in the task list." defaultValue={task?.summary} required />
      <Textarea
        name="content"
        label="Guide (Markdown)"
        rows={18}
        className="font-mono text-[13px]"
        hint="Use # headings, - lists, **bold**, [links](https://…), and - [ ] checklists."
        defaultValue={task?.content}
        required
      />
      <Textarea
        name="submissionHint"
        label="What should the member submit?"
        rows={2}
        placeholder="e.g. A short summary of what you did + link to your screenshot."
        defaultValue={task?.submissionHint ?? ""}
      />
      <div className="space-y-2">
        <Checkbox
          name="isFree"
          label="Free task"
          hint="Task #1 of every project is always free. Tick to make this one free too."
          defaultChecked={task?.isFree ?? false}
        />
        <Checkbox name="isPublished" label="Published (visible to members)" defaultChecked={task?.isPublished ?? true} />
      </div>
      <SubmitButton>{task ? "Save task" : "Create task"}</SubmitButton>
    </ActionForm>
  );
}

/** Type-DELETE-to-confirm form for removing a project or platform (and everything inside it). */
export function DeleteCatalogForm({ kind, id, name }: { kind: "project" | "platform"; id: string; name: string }) {
  return (
    <ActionForm
      action={kind === "project" ? deleteProjectAction : deletePlatformAction}
      confirm={`Delete “${name}”? This can't be undone.`}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">
        {kind === "project"
          ? "Deletes this project, all its tasks and everyone's progress on them."
          : "Deletes this platform with all its projects, tasks and progress."}
      </p>
      <Input name="confirm" label="Type DELETE to confirm" autoComplete="off" wrapperClassName="max-w-xs" />
      <SubmitButton variant="danger" size="sm" pendingText="Deleting…">
        Delete {kind}
      </SubmitButton>
    </ActionForm>
  );
}
