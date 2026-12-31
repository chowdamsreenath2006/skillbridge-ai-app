import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const tooltipStyle = {
  backgroundColor: "rgba(10, 15, 32, 0.94)",
  border: "1px solid rgba(148, 163, 184, 0.25)",
  borderRadius: "12px",
  color: "#f8fafc",
  fontSize: "12px",
};

export function SkillCoverageDonut({
  data,
  centerValue,
  centerLabel = "Readiness",
}: {
  data: { name: string; value: number; color: string }[];
  centerValue: number;
  centerLabel?: string;
}) {
  const nonZero = data.some((d) => d.value > 0);
  const chartData = nonZero ? data : [{ name: "No Data", value: 1, color: "#334155" }];

  return (
    <div className="relative h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={62}
            outerRadius={88}
            paddingAngle={nonZero ? 4 : 0}
            stroke="none"
          >
            {chartData.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-7">
        <span className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">
          {Math.round(centerValue)}%
        </span>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {centerLabel}
        </span>
      </div>
    </div>
  );
}

export function ExistingVsMissingBar({
  data,
}: {
  data: { category: string; matched: number; related: number; missing: number }[];
}) {
  const trimmed = data.slice(0, 6).map((d) => ({
    ...d,
    shortCategory: d.category.length > 14 ? d.category.slice(0, 12) + "…" : d.category,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={trimmed} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="shortCategory" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="matched" name="Matched" stackId="a" fill="#22d3ee" radius={[0, 0, 4, 4]} />
          <Bar dataKey="related" name="Related" stackId="a" fill="#a855f7" />
          <Bar dataKey="missing" name="Missing" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SkillPriorityChart({
  data,
}: {
  data: { priority: string; count: number }[];
}) {
  const colorMap: Record<string, string> = {
    Critical: "#f43f5e",
    High: "#f59e0b",
    Medium: "#3b82f6",
    Low: "#64748b",
  };

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 18, left: 6, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="priority" width={62} tick={{ fontSize: 12, fill: "#cbd5e1" }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="count" name="Missing Skills" radius={[0, 8, 8, 0]} barSize={24}>
            {data.map((entry) => (
              <Cell key={entry.priority} fill={colorMap[entry.priority] || "#22d3ee"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LearningProgressChart({
  data,
}: {
  data: { label: string; actual: number | null; target: number }[];
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 14, left: -16, bottom: 4 }}>
          <defs>
            <linearGradient id="targetGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#a855f7" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#a855f7" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} unit="%" />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Area type="monotone" dataKey="target" name="Projected Readiness" stroke="#a855f7" strokeWidth={2.5} fill="url(#targetGrad)" />
          <Area type="monotone" dataKey="actual" name="Actual Readiness" stroke="#22d3ee" strokeWidth={2.5} fill="url(#actualGrad)" connectNulls />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BeforeAfterChart({
  before,
  current,
  after,
}: {
  before: number;
  current: number;
  after: number;
}) {
  const data = [
    { stage: "Before Learning", score: before, fill: "#64748b" },
    { stage: "Current", score: current, fill: "#22d3ee" },
    { stage: "After Learning", score: after, fill: "#a855f7" },
  ];
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="score" name="Readiness Score" radius={[10, 10, 0, 0]} barSize={48}>
            {data.map((entry) => (
              <Cell key={entry.stage} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
