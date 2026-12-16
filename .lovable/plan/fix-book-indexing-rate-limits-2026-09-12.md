# Fix book indexing rate limits

## Changes
- Send multiple book passages in each Gemini embedding request instead of one request per passage.
- Respect Gemini's requested retry delay and use bounded backoff for temporary quota errors.
- Reduce repeated browser retries so a paused book resumes safely without creating another request burst.
- Preserve already indexed passages and keep the existing progress display accurate.

## Verification
- Test the batching and retry behavior with focused checks.
- Confirm the app compiles and the affected admin screen still loads correctly.

## Technical details
- Add a batch embedding helper using Gemini's batch embedding endpoint.
- Update the indexing server function to save returned vectors in one pass and expose temporary pauses cleanly.
