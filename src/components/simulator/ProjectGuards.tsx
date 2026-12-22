import { useRef } from "react";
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
import type { CircuitDraft } from "@/lib/pneumatics/storage";

interface UnsavedChangesDialogProps {
  open: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

/** Pergunta o que fazer com as alterações antes de trocar o circuito da bancada. */
export function UnsavedChangesDialog({
  open,
  onCancel,
  onDiscard,
  onSave,
}: UnsavedChangesDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Salvar as alterações deste circuito?</AlertDialogTitle>
          <AlertDialogDescription>
            O circuito da bancada tem alterações que ainda não foram salvas. Sem salvar, elas serão
            perdidas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button type="button" variant="outline" onClick={onDiscard}>
            Continuar sem salvar
          </Button>
          <Button type="button" onClick={onSave}>
            Salvar e continuar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

interface RecoverDraftDialogProps {
  draft: CircuitDraft | null;
  onRecover: (draft: CircuitDraft) => void;
  onDiscard: () => void;
}

/** Oferece o circuito que ficou sem salvar na última visita. */
export function RecoverDraftDialog({ draft, onRecover, onDiscard }: RecoverDraftDialogProps) {
  const recoverRef = useRef<HTMLButtonElement>(null);
  if (!draft) return null;
  const savedAt = new Date(draft.savedAt);
  const when = Number.isNaN(savedAt.getTime())
    ? ""
    : ` em ${savedAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`;
  const count = draft.circuit.components.length;

  return (
    <AlertDialog open>
      {/* A escolha é obrigatória: fechar com Esc deixaria o destino do circuito indefinido. */}
      <AlertDialogContent
        onEscapeKeyDown={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          // Enter logo ao abrir deve recuperar, nunca descartar
          event.preventDefault();
          recoverRef.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Recuperar o circuito não salvo?</AlertDialogTitle>
          <AlertDialogDescription>
            “{draft.name}” foi alterado{when} e não chegou a ser salvo. Ele tem {count}{" "}
            {count === 1 ? "componente" : "componentes"}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onDiscard}>Descartar e começar vazio</AlertDialogCancel>
          <AlertDialogAction ref={recoverRef} onClick={() => onRecover(draft)}>
            Recuperar circuito
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
