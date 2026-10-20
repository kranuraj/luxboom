// Each member gets a steady colour from their account id. Signal green and purple are left out.
const COLORS = ["#3B5BDB", "#0C8599", "#D9480F", "#C2255C", "#5F3DC4", "#1971C2", "#8D5524", "#495057"];

function colorFor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function Avatar({ name, id, size = 36 }: { name: string | null; id: string; size?: number }) {
  const initial = (name?.trim()[0] ?? "?").toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, background: colorFor(id), fontSize: size * 0.42 }} aria-hidden="true">
      {initial}
    </span>
  );
}
