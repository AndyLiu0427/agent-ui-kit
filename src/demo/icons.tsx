const base = {
  width: 18, height: 18, viewBox: "0 0 18 18", fill: "none", stroke: "currentColor",
  strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
} as const;

export const PlayIcon = () => <svg {...base}><path d="M6 4.2v9.6l7.6-4.8z" fill="currentColor" /></svg>;
export const PauseIcon = () => <svg {...base} strokeWidth={2.75}><path d="M6.5 4.75v8.5M11.5 4.75v8.5" /></svg>;
export const ReplayIcon = () => <svg {...base}><path d="M4 9a5 5 0 1 0 1.6-3.7M4 3.5v2.7h2.7" /></svg>;
export const ChatIcon = () => <svg {...base}><path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h9A1.5 1.5 0 0 1 15 5.500v5a1.5 1.5 0 0 1-1.5 1.500H8l-3 2.500V12h-.5A1.5 1.5 0 0 1 3 10.500z" /></svg>;
export const BoxIcon = () => <svg {...base}><path d="m9 2.8 5.5 2.900v6.600L9 15.200l-5.5-2.900V5.700zM3.5 5.7 9 8.600l5.5-2.900M9 8.600v6.6" /></svg>;
export const ChartIcon = () => <svg {...base}><path d="M4 14V9.500M9 14V4M14 14V7" /></svg>;
export const ReceiptIcon = () => <svg {...base}><path d="M4.5 3h9v12l-2.25-1.500L9 15l-2.25-1.500L4.5 15zM7.2 6.700h3.600M7.2 9.700h3.6" /></svg>;
export const StampIcon = () => <svg {...base}><path d="M7.5 9.500c.6-1.4-.8-2.2-.8-4a2.3 2.3 0 0 1 4.6 0c0 1.8-1.4 2.6-.8 4M3.8 12.500v-1.200A1.8 1.8 0 0 1 5.6 9.500h6.800a1.8 1.8 0 0 1 1.8 1.800v1.200zM4.5 15h9" /></svg>;
export const CodeIcon = () => <svg {...base}><path d="m6 5.5-3.5 3.500L6 12.500M12 5.500l3.5 3.5-3.5 3.5" /></svg>;
export const GitHubIcon = () => (
  <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M8 .2a8 8 0 0 0-2.53 15.590c.4.07.55-.170.55-.380v-1.340c-2.23.480-2.7-1.07-2.7-1.07-.360-.930-.890-1.18-.890-1.18-.730-.500.06-.490.06-.490.8.060 1.23.830 1.23.830.71 1.22 1.87.870 2.33.660.07-.520.28-.870.51-1.07-1.78-.200-3.64-.890-3.64-3.95 0-.870.31-1.59.820-2.15-.080-.200-.360-1.02.080-2.12 0 0 .670-.210 2.2.820a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.820 2.2-.820.44 1.1.160 1.92.080 2.12.510.56.820 1.27.820 2.15 0 3.07-1.87 3.75-3.65 3.95.290.25.540.73.540 1.480v2.190c0 .210.15.460.55.380A8 8 0 0 0 8 .2" />
  </svg>
);
