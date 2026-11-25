export function Avatar({ src, name, size = 36 }: { src: string | null; name: string; size?: number }) {
  const style = { width: size, height: size };
  if (src) {
    // no-referrer: Google avatar URLs can reject requests that carry a localhost referrer
    return <img src={src} alt="" referrerPolicy="no-referrer" style={style} className="rounded-full object-cover" />;
  }
  return (
    <span style={style} className="flex items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
