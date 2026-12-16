import { createFileRoute } from "@tanstack/react-router";

import { AiError, transcribeAudio } from "@/lib/ai.server";

const MAX_BYTES = 14 * 1024 * 1024;

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof File) || file.size === 0) {
          return jsonError("Please record some audio first.", 400);
        }
        if (file.size > MAX_BYTES) return jsonError("That recording is too long.", 413);

        try {
          const bytes = await file.arrayBuffer();
          const text = (await transcribeAudio(bytes, file.type || "audio/wav")).trim();
          if (!text) return jsonError("I couldn't hear anything — please try again.", 422);
          return new Response(JSON.stringify({ text }), {
            headers: { "content-type": "application/json" },
          });
        } catch (error) {
          if (error instanceof AiError) return jsonError(error.message, error.status);
          console.error("Transcription failed", error);
          return jsonError("Could not transcribe that audio — please try again.", 500);
        }
      },
    },
  },
});
