import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

const START = -225;
const SWEEP = 270;
const point = (angle: number, r: number): string => {
  const a = (angle * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};
const arc = (from: number, to: number, r: number): string =>
  to - from < 0.1 ? '' : `M${point(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, r)}`;

export interface GaugeZone {
  from: number;
  to: number;
  tone: 'good' | 'warn' | 'bad';
}
export interface GaugeProps {
  value: number | null;
  max: number;
  /** Numbered marks around the dial. */
  marks: number;
  /** Thin ticks between two numbered marks. */
  minor?: number;
  zones?: GaugeZone[];
  format: (n: number) => string;
  /** Printed on the face like "×1000" on a rev counter. */
  scale?: string;
  title: string;
  reading: ReactNode;
  detail?: ReactNode;
  /** What a screen reader says instead of the drawing. */
  label: string;
  size?: 'large' | 'small';
}

/** An analogue dial. On first show the needle sweeps to the end and back, like an instrument cluster at ignition. */
export function Gauge({
  value,
  max,
  marks,
  minor = 4,
  zones = [],
  format,
  scale,
  title,
  reading,
  detail,
  label,
  size = 'small',
}: GaugeProps) {
  const target = value === null || max <= 0 ? 0 : Math.min(1.03, Math.max(0, value / max));
  const [needle, setNeedle] = useState(0);
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (awake || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setNeedle(target);
      return;
    }
    const up = setTimeout(() => setNeedle(1), 80);
    const settle = setTimeout(() => setAwake(true), 760);
    return () => {
      clearTimeout(up);
      clearTimeout(settle);
    };
  }, [awake, target]);

  const at = (share: number) => START + SWEEP * share;
  const steps = marks * (minor + 1);
  return (
    <figure className={`gauge gauge-${size}`} role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle className="gauge-bezel" cx="100" cy="100" r="97" />
        <circle className="gauge-face" cx="100" cy="100" r="92.5" />
        <path className="gauge-track" d={arc(START, START + SWEEP, 84)} />
        {zones.map((z) => (
          <path key={z.tone + z.from} className={`gauge-zone tone-${z.tone}`} d={arc(at(z.from / max), at(Math.min(1, z.to / max)), 84)} />
        ))}
        {Array.from({ length: steps + 1 }, (_, i) => {
          const major = i % (minor + 1) === 0;
          const a = at(i / steps);
          return <path key={i} className={major ? 'gauge-tick major' : 'gauge-tick'} d={`M${point(a, 80)}L${point(a, major ? 68 : 74)}`} />;
        })}
        {Array.from({ length: marks + 1 }, (_, i) => {
          const [x, y] = point(at(i / marks), size === 'large' ? 56 : 55).split(' ');
          return (
            <text key={i} className="gauge-number" x={x} y={y} dy="0.35em">
              {format((max / marks) * i)}
            </text>
          );
        })}
        {scale && (
          <text className="gauge-scale" x="100" y="74">
            {scale}
          </text>
        )}
        <g className="gauge-needle" style={{ transform: `rotate(${(START + SWEEP * needle).toFixed(2)}deg)` }}>
          <path d="M84 97.2L176 99.2a.8.8 0 0 1 0 1.6L84 102.8z" />
        </g>
        <circle className="gauge-hub" cx="100" cy="100" r="9" />
        <circle className="gauge-cap" cx="100" cy="100" r="4" />
      </svg>
      <figcaption aria-hidden="true">
        <strong>{reading}</strong>
        <span>{title}</span>
        {detail && <small>{detail}</small>}
      </figcaption>
    </figure>
  );
}

/** A stopwatch face: the hand goes round once a minute, the ring fills once an hour. */
export function Stopwatch({ seconds, running }: { seconds: number; running: boolean }) {
  const second = (seconds % 60) * 6;
  const hour = ((seconds % 3600) / 3600) * 359.9;
  return (
    <svg className={running ? 'stopwatch running' : 'stopwatch'} viewBox="0 0 200 200" aria-hidden="true">
      <circle className="gauge-bezel" cx="100" cy="100" r="97" />
      <circle className="gauge-face" cx="100" cy="100" r="92.5" />
      <circle className="gauge-track" cx="100" cy="100" r="84" fill="none" />
      <path className="stopwatch-hour" d={arc(-90, -90 + hour, 84)} />
      {Array.from({ length: 60 }, (_, i) => (
        <path key={i} className={i % 5 ? 'gauge-tick' : 'gauge-tick major'} d={`M${point(i * 6, 77)}L${point(i * 6, i % 5 ? 72 : 66)}`} />
      ))}
      <g className="gauge-needle" style={{ transform: `rotate(${second - 90}deg)`, transition: second === 0 ? 'none' : undefined }}>
        <path d="M78 97.8L172 99.3a.7.7 0 0 1 0 1.4L78 102.2z" />
      </g>
      <circle className="gauge-hub" cx="100" cy="100" r="8" />
      <circle className="gauge-cap" cx="100" cy="100" r="3.5" />
    </svg>
  );
}

/** Rolling counter wheels, like the odometer in a dashboard. */
export function Odometer({ value, digits = 5, label }: { value: number; digits?: number; label: string }) {
  const text = String(Math.max(0, Math.round(value))).padStart(digits, '0');
  const [shown, setShown] = useState('0'.repeat(text.length));
  useEffect(() => {
    const id = setTimeout(() => setShown(text), 200);
    return () => clearTimeout(id);
  }, [text]);
  return (
    <span className="odometer" role="img" aria-label={`${label}: ${value}`}>
      {[...shown.padStart(text.length, '0')].map((d, i) => (
        <span key={text.length - i} className="odometer-wheel" aria-hidden="true">
          <span style={{ transform: `translateY(${-10 * Number(d)}%)` }}>
            {Array.from({ length: 10 }, (_, n) => (
              <b key={n}>{n}</b>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
