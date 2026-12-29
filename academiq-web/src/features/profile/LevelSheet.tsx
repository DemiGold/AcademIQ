import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Sheet from "../../components/ui/Sheet";
import Button from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Page";
import { setMyLevel } from "../../services/api";
import { useAcademicPosition } from "../../hooks/queries";
import { useAuthStore } from "../../stores/authStore";
import { sessionName } from "../../lib/utils";

/** Lets a student set their own level. Nobody is ever moved up automatically. */
export default function LevelSheet({ confirming = false, onClose }: { confirming?: boolean; onClose: () => void }) {
  const { setup, level, levelOpen, session } = useAcademicPosition();
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState<number | null>(levelOpen ? level : null);

  const save = useMutation({
    mutationFn: () => setMyLevel(choice!),
    onSuccess: async () => {
      await useAuthStore.getState().refreshProfile();
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      onClose();
    },
  });

  return (
    <Sheet
      title={confirming && session ? `Your level for ${sessionName(session)}` : "Change your level"}
      description="This decides which courses you see. Your history and GPA records stay as they are."
      onClose={onClose}
    >
      <div className="space-y-4 pt-1">
        <Segmented
          label="Level"
          value={choice ?? 0}
          options={(setup?.levels ?? []).map((l) => ({ value: l, label: `${l} Level` }))}
          onChange={setChoice}
        />
        {save.isError && (
          <p role="alert" className="text-sm text-brand-danger">
            {save.error.message}
          </p>
        )}
        <Button fullWidth disabled={choice === null || save.isPending} loading={save.isPending} onClick={() => save.mutate()}>
          {confirming ? "Confirm" : "Save"}
        </Button>
      </div>
    </Sheet>
  );
}
