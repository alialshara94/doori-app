// Load apps/api/.env into process.env before anything else is imported.
// Missing file is fine (e.g. in production the variables come from the host).
try {
  process.loadEnvFile();
} catch {
  // no .env file
}
