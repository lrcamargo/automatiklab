import { useEffect, useRef, useState } from "react";
import { Download, FolderOpen, Pencil, Trash2, Upload } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MAX_PROJECT_NAME,
  countUnreadableProjects,
  deleteProject,
  exportProject,
  getProject,
  importProject,
  listProjects,
  renameProject,
  type ProjectSummary,
} from "@/lib/pneumatics/storage";
import { pressureReviewMessage } from "@/lib/pneumatics/pressure";
import type { Circuit } from "@/lib/pneumatics/types";

interface ProjectsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** circuito atual, usado na exportação do arquivo aberto */
  circuit: Circuit;
  currentName: string;
  /** pede a carga de um circuito; a bancada confirma antes se houver alterações */
  onLoad: (circuit: Circuit, name: string, id: string, message?: string) => void;
  onRenamed: (id: string, name: string) => void;
  onDeleted: (id: string) => void;
  onMessage: (text: string) => void;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

/**
 * Biblioteca de projetos gravados no navegador: abrir, renomear, excluir,
 * exportar e importar. Tudo vive em `localStorage`, então a lista é relida a
 * cada abertura em vez de manter estado espelhado.
 */
export function ProjectsDialog({
  open,
  onOpenChange,
  circuit,
  currentName,
  onLoad,
  onRenamed,
  onDeleted,
  onMessage,
}: ProjectsDialogProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const [unreadable, setUnreadable] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    setProjects(listProjects());
    setUnreadable(countUnreadableProjects());
  };

  useEffect(() => {
    if (open) refresh();
  }, [open]);

  const handleLoad = (id: string) => {
    const project = getProject(id);
    if (!project) {
      onMessage("Projeto não encontrado.");
      refresh();
      return;
    }
    onLoad(
      project.circuit,
      project.name,
      project.id,
      project.pressureReview?.length ? pressureReviewMessage(project.pressureReview) : undefined,
    );
    onOpenChange(false);
  };

  const handleDelete = ({ id, name }: ProjectSummary) => {
    try {
      deleteProject(id);
      onDeleted(id);
      onMessage(`Projeto "${name}" excluído.`);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Não foi possível excluir o projeto.");
    }
    refresh();
  };

  const commitRename = (id: string) => {
    if (draftName.trim()) {
      try {
        renameProject(id, draftName);
        const renamed = getProject(id);
        if (renamed) onRenamed(id, renamed.name);
      } catch (error) {
        onMessage(error instanceof Error ? error.message : "Não foi possível renomear o projeto.");
      }
    }
    setRenamingId(null);
    refresh();
  };

  /** Exporta o circuito que está na bancada como arquivo .json. */
  const handleExport = () => {
    const blob = new Blob([exportProject(currentName, circuit)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${currentName.replace(/[^\w-]+/g, "-").toLowerCase() || "circuito"}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    const result = importProject(await file.text());
    if (!result.ok) {
      onMessage(result.error);
      return;
    }
    const review = result.pressureReview.length
      ? ` ${pressureReviewMessage(result.pressureReview)}`
      : "";
    onLoad(result.circuit, result.name, "", `Circuito "${result.name}" importado.${review}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Meus projetos</DialogTitle>
          <DialogDescription>
            Os circuitos ficam gravados neste navegador. Limpar os dados do site apaga a lista, por
            isso exporte em .json o que quiser guardar.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-80 overflow-y-auto">
          {projects.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Nenhum projeto salvo ainda. Monte um circuito e use “Salvar projeto”.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {projects.map((project) => (
                <li key={project.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    {renamingId === project.id ? (
                      <input
                        autoFocus
                        maxLength={MAX_PROJECT_NAME}
                        aria-label="Novo nome do projeto"
                        value={draftName}
                        onChange={(event) => setDraftName(event.target.value)}
                        onBlur={() => commitRename(project.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") commitRename(project.id);
                          if (event.key === "Escape") setRenamingId(null);
                        }}
                        className="w-full rounded-sm border border-border bg-surface px-2 py-1 text-sm"
                      />
                    ) : (
                      <p className="truncate text-sm font-medium">{project.name}</p>
                    )}
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {project.componentCount} componentes · {project.tubeCount} mangueiras ·{" "}
                      {formatDate(project.updatedAt)}
                    </p>
                  </div>
                  <Button type="button" size="sm" onClick={() => handleLoad(project.id)}>
                    Abrir
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Renomear"
                    onClick={() => {
                      setRenamingId(project.id);
                      setDraftName(project.name);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Excluir"
                    onClick={() => setDeleting(project)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {unreadable > 0 && (
          <p className="text-xs text-muted-foreground">
            {unreadable === 1
              ? "1 projeto não pôde ser lido por esta versão. Ele continua guardado neste navegador."
              : `${unreadable} projetos não puderam ser lidos por esta versão. Eles continuam guardados neste navegador.`}
          </p>
        )}

        <DialogFooter className="sm:justify-between">
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleExport}>
              <Download className="size-4" /> Exportar atual
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-4" /> Importar .json
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleImportFile(file);
                event.target.value = "";
              }}
            />
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            <FolderOpen className="size-4" /> Fechar
          </Button>
        </DialogFooter>

        <AlertDialog
          open={deleting !== null}
          onOpenChange={(next) => {
            if (!next) setDeleting(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir “{deleting?.name}”?</AlertDialogTitle>
              <AlertDialogDescription>
                O projeto sai deste navegador e não pode ser recuperado depois.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (deleting) handleDelete(deleting);
                }}
              >
                Excluir projeto
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
