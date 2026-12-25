/**
 * "Hoje" dos testes: o dia em São Paulo, como no app e nas fixtures (`current_date` do `psql`). O processo do Playwright
 * roda em UTC no CI: `new Date().getFullYear()` e `toISOString()` já estão amanhã entre 21h e 0h (ESLint recusa).
 */
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export const currentYear = () => Number(today().slice(0, 4));
