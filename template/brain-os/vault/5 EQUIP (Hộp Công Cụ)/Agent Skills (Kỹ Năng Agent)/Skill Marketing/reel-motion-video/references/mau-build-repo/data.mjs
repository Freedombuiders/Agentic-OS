// Content of "283 agent — tuyển cả công ty AI". Block numbers = SRT blocks (1-based).
// Source: github.com/msitarzewski/agency-agents @ b37b5bb (24/10/2026), checked 29/10/2026:
// agents = .md files with frontmatter `name:` in each division folder of divisions.json; colours = divisions.json.
export const STARS = 165022; // gh api repos/msitarzewski/agency-agents → stargazers_count, 29/10/2026
export const FORKS = 26645;
export const DIVS = [
  { id: 'engineering', vi: 'Kỹ thuật', n: 66, c: '#3B82F6' },
  { id: 'specialized', vi: 'Chuyên biệt', n: 59, c: '#6366F1' },
  { id: 'marketing', vi: 'Marketing', n: 37, c: '#F97316' },
  { id: 'game-development', vi: 'Làm game', n: 21, c: '#A855F7' },
  { id: 'gis', vi: 'Bản đồ GIS', n: 13, c: '#14B8A6' },
  { id: 'security', vi: 'Bảo mật', n: 12, c: '#EF4444' },
  { id: 'design', vi: 'Thiết kế', n: 10, c: '#EC4899' },
  { id: 'sales', vi: 'Bán hàng', n: 9, c: '#10B981' },
  { id: 'testing', vi: 'Kiểm thử', n: 9, c: '#F59E0B' },
  { id: 'paid-media', vi: 'Quảng cáo', n: 7, c: '#EAB308' },
  { id: 'project-management', vi: 'Quản lý dự án', n: 7, c: '#0EA5E9' },
  { id: 'academic', vi: 'Học thuật', n: 6, c: '#8B5CF6' },
  { id: 'product', vi: 'Sản phẩm', n: 6, c: '#D946EF' },
  { id: 'spatial-computing', vi: 'Không gian 3D', n: 6, c: '#06B6D4' },
  { id: 'support', vi: 'Hỗ trợ', n: 6, c: '#84CC16' },
  { id: 'finance', vi: 'Tài chính', n: 5, c: '#22C55E' },
  { id: 'healthcare', vi: 'Y tế', n: 3, c: '#0D9488' },
  { id: 'research', vi: 'Nghiên cứu', n: 1, c: '#7C3AED' },
];
export const TOTAL_AGENTS = DIVS.reduce((n, d) => n + d.n, 0); // 283

// Bar chart of the org (screen px): one row per division, one cell per agent.
export const ORG = { y0: 548, pitch: 38, cellX: 316, cellW: 8, cellH: 24, cellP: 10 };

// tools.json: 17 tools; Claude Code + 16 others. logo = file in assets/img/logos (null → name only)
export const TOOLS = [
  { n: 'Codex', logo: 'codex-color.svg' }, { n: 'Gemini CLI', logo: 'google-gemini-color.svg' }, { n: 'GitHub Copilot', logo: 'github-copilot.svg', mono: 1 },
  { n: 'Qwen Code', logo: 'qwen-color.svg' }, { n: 'Cursor', logo: 'cursor.svg', mono: 1 }, { n: 'opencode', logo: 'opencode.svg', mono: 1 },
  { n: 'Osaurus', logo: null }, { n: 'Aider', logo: 'aider.svg', mono: 1 }, { n: 'Antigravity', logo: 'google-antigravity-color.svg' },
  { n: 'Kimi', logo: 'kimi-color.svg' }, { n: 'OpenClaw', logo: null }, { n: 'Windsurf', logo: 'windsurf.svg', mono: 1 },
  { n: 'Hermes', logo: null }, { n: 'Mistral Vibe', logo: 'mistral-color.svg' }, { n: 'ZCode', logo: null }, { n: 'DeepSeek', logo: 'deepseek-color.svg' },
];
// examples/workflow-landing-page.md — 4 agents, one day
export const TEAM = [
  { e: '✍️', n: 'Content Creator', vi: 'Viết nội dung', when: 0 },
  { e: '🎨', n: 'UI Designer', vi: 'Thiết kế bố cục', when: 0 },
  { e: '🖥️', n: 'Frontend Developer', vi: 'Dựng trang', when: 1 },
  { e: '🚀', n: 'Growth Hacker', vi: 'Tối ưu chuyển đổi', when: 2 },
];
