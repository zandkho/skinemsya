import type { Person } from "../lib/group";
const colors = ["#ffcb83", "#f9b9ba", "#a9d8fa", "#c7b9f4", "#b5e5c4", "#ffe395"];
export function Avatar({ p }: { p: Person }) {
  const n = p.avatar % 6,
    female = n % 2 === 1,
    hair = ["#663a2a", "#432b27", "#352e32", "#b34b25", "#221e22", "#815133"][n];
  const skin = ["#f8b27d", "#ffbf91", "#d49063", "#ffd0a1", "#a95f40", "#ed9d66"][n];
  return (
    <svg
      viewBox="0 0 48 48"
      className="avatar"
      aria-hidden="true"
      style={{ background: colors[p.avatar % 6] }}
    >
      {female && (
        <>
          <circle cx="24" cy="21" r="15" fill={hair} />
          <path d="M10 15L5 39Q25 48 44 38L38 15Z" fill={hair} />
        </>
      )}
      <path
        d="M4 50q2-15 20-15t20 15"
        fill={["#325f61", "#f66331", "#fcaf37", "#6947ad", "#e45e5c", "#30516a"][n]}
      />
      <path fill={skin} d="M20 30v7q4 6 8 0v-7z" />
      <path fill="#412724" opacity=".3" d="M20 33l8-1-8 5z" />
      <g transform={n === 1 || n === 2 ? "translate(48) scale(-1 1)" : ""}>
        <circle cx="13" cy="24" r="3" fill={skin} />
        <circle cx="35" cy="24" r="3" fill={skin} />
        <rect x="13" y="9" width="22.5" height="25.5" rx="10" fill={skin} />
        <path
          d={
            female
              ? "M12 24Q7 6 24 6Q40 6 36 24Q34 16 24 13Q21 19 14 20Z"
              : "M12 23Q6 16 12 12Q11 6 18 7Q22 1 28 6Q38 3 37 10Q42 18 33 16L26 14Q23 19 16 17L15 23Z"
          }
          fill={hair}
        />
        {n === 3 && <circle cx="17" cy="8" r="6" fill={hair} />}
        {n === 2 && (
          <path d="M10 17Q10 3 24 4Q36 5 37 14L43 17Q38 20 31 17Q24 14 10 17" fill="#28729a" />
        )}
        <g fill="#30201e">
          <ellipse cx="22" cy="23" rx="1.25" ry="1.7" />
          <ellipse cx="31" cy="23" rx="1.25" ry="1.7" />
        </g>
        <path
          d="M24 28q3 3 6-.6"
          stroke="#542f2a"
          strokeWidth="1.35"
          fill="none"
          strokeLinecap="round"
        />
        {(n === 0 || n === 5) && (
          <g stroke="#29292b" strokeWidth="1.3" fill="none">
            <circle cx="21" cy="23" r="4.3" />
            <circle cx="32" cy="23" r="4.3" />
            <path d="M25 22h3m-11 0-5-1" />
          </g>
        )}
      </g>
    </svg>
  );
}
