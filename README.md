# CS205 Mock Midterm — source archive

A timed examination UI with autosave, flagged questions, MCQ marking, written answers and a server-side AI marking route. This public archive contains invented parcel/token examples in the original 15-MCQ/five-written structure, not the original course questions or reference paper.

## Build

Use Node.js 24 or newer. No third-party runtime dependencies are required.

```sh
npm run build
npm run validate
```

The build regenerates the ignored `worker/index.js` and `dist/` using only the sample assets. Serve the built Worker with a compatible local Worker runtime, or host `assets/` statically to explore the UI without the AI route. Configure your own server-side `OPENAI_API_KEY` only in a private environment. Add authentication and an appropriate usage limit before enabling AI marking for a wider audience. No original key, user record or hosting identity is included.

See [the reusable gamification build guide](docs/building-a-gamified-quiz-site.md), including the proposed compact Double Down and downloadable feedback designs.
