import { useId } from "react";
import { layerPath, waveFor } from "@/lib/avatar";

/** A member's icon: their own waves, the same everywhere (they can't change it for now). Purple is the admin's. */
export function Avatar({ id, admin = false, size = 36 }: { id: string; admin?: boolean; size?: number }) {
  const clip = useId();
  const wave = waveFor(id, admin);
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <circle cx={50} cy={50} r={50} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {/* Plain until we know who it is (no "guest" waves that then change). */}
        <rect width={100} height={100} fill={id ? wave.colors[0] : "#aab6c6"} />
        {id && (
          <g transform={`rotate(${wave.tilt} 50 50)`}>
            {[0, 1, 2, 3].map((i) => (
              <path key={i} d={layerPath(wave, i)} fill={wave.colors[i + 1]} />
            ))}
          </g>
        )}
      </g>
    </svg>
  );
}
