import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
// QA local de ponta a ponta do portal: com ICARUS_PORTAL_EDGE, as rotas públicas vão para a Edge portal, como no Caddy.
const portalEdge = process.env.ICARUS_PORTAL_EDGE
const proxy = portalEdge ? Object.fromEntries(["^/(\\?|$)", "^/cursos/", "^/prateleira/?(\\?|$)", "^/(sitemap\\.xml|robots\\.txt)$", "^/portal-arquivos/"].map((route) => [route, portalEdge])) : undefined
export default defineConfig({ plugins: [react()], server: { host: "127.0.0.1", port: 8088, strictPort: true, allowedHosts: ["localhost", "tiberio.localhost"], proxy }, preview: { host: "127.0.0.1", port: 8088, strictPort: true }, build: { sourcemap: false } })
