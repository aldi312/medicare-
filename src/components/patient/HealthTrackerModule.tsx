import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BellRing,
  Calculator,
  Download,
  Droplets,
  Flame,
  HeartPulse,
  Loader2,
  Moon,
  Plus,
  Scale,
  Smartphone,
  Target,
  Thermometer,
  TrendingDown,
  TrendingUp,
  Wind,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { HealthMetric } from "../../shared/types";
import { EmptyState, formatDateId, formatDateTimeId } from "../common/UiPrimitives";

type TimeframeOption = "today" | "7d" | "30d" | "90d";
type MetricChartKey =
  | "blood_pressure"
  | "heart_rate"
  | "weight"
  | "bmi"
  | "blood_glucose"
  | "spo2"
  | "sleep"
  | "activity";

interface MetricConfig {
  key: MetricChartKey;
  label: string;
  unit: string;
  targetHint: string;
  getValue: (m: HealthMetric) => number | undefined;
  getSecondary?: (m: HealthMetric) => number | undefined;
  formatValue: (m: HealthMetric) => string;
}

const METRIC_CONFIGS: MetricConfig[] = [
  {
    key: "blood_pressure",
    label: "Tekanan Darah",
    unit: "mmHg",
    targetHint: "Normal < 120/80 mmHg",
    getValue: (m) => m.systolic,
    getSecondary: (m) => m.diastolic,
    formatValue: (m) =>
      m.systolic !== undefined ? `${m.systolic}/${m.diastolic ?? "-"}` : "-",
  },
  {
    key: "heart_rate",
    label: "Detak Jantung",
    unit: "bpm",
    targetHint: "Istirahat 60–100 bpm",
    getValue: (m) => m.heartRate,
    formatValue: (m) => (m.heartRate !== undefined ? `${m.heartRate}` : "-"),
  },
  {
    key: "weight",
    label: "Berat Badan",
    unit: "kg",
    targetHint: "Pantau tren mingguan",
    getValue: (m) => m.weightKg,
    formatValue: (m) => (m.weightKg !== undefined ? `${m.weightKg}` : "-"),
  },
  {
    key: "bmi",
    label: "Indeks Massa Tubuh (BMI)",
    unit: "kg/m²",
    targetHint: "Ideal Asia-Pasifik 18.5–22.9",
    getValue: (m) => m.bmi,
    formatValue: (m) => (m.bmi !== undefined ? `${m.bmi}` : "-"),
  },
  {
    key: "blood_glucose",
    label: "Gula Darah",
    unit: "mg/dL",
    targetHint: "Puasa 70–99 mg/dL",
    getValue: (m) => m.bloodSugarMgDl,
    formatValue: (m) =>
      m.bloodSugarMgDl !== undefined ? `${m.bloodSugarMgDl}` : "-",
  },
  {
    key: "spo2",
    label: "Saturasi Oksigen",
    unit: "% SpO2",
    targetHint: "Normal 95–100%",
    getValue: (m) => m.spo2Percent,
    formatValue: (m) => (m.spo2Percent !== undefined ? `${m.spo2Percent}%` : "-"),
  },
  {
    key: "sleep",
    label: "Durasi Tidur",
    unit: "jam",
    targetHint: "Dewasa 7–9 jam/malam",
    getValue: (m) => m.sleepHours,
    formatValue: (m) => (m.sleepHours !== undefined ? `${m.sleepHours} jam` : "-"),
  },
  {
    key: "activity",
    label: "Aktivitas Harian",
    unit: "menit",
    targetHint: "Rekomendasi ≥ 30 mnt/hari",
    getValue: (m) => m.exerciseMinutes,
    formatValue: (m) =>
      m.exerciseMinutes !== undefined ? `${m.exerciseMinutes} mnt` : "-",
  },
];

function classifyBmi(bmi: number): { label: string; tone: string } {
  if (bmi < 18.5) return { label: "Berat Badan Kurang", tone: "text-amber-700 bg-amber-50 border-amber-200" };
  if (bmi < 23) return { label: "Normal (Ideal)", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" };
  if (bmi < 25) return { label: "Berisiko Kelebihan Berat", tone: "text-amber-700 bg-amber-50 border-amber-200" };
  return { label: "Obesitas", tone: "text-red-700 bg-red-50 border-red-200" };
}

export function HealthTrackerModule() {
  const { data, isLoadingData, dataError, refreshData, notify } = useApp();
  const [timeframe, setTimeframe] = useState<TimeframeOption>("30d");
  const [activeChart, setActiveChart] = useState<MetricChartKey>("blood_pressure");
  const [showLogModal, setShowLogModal] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [savingMetric, setSavingMetric] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [metricError, setMetricError] = useState<string | null>(null);
  const [goalError, setGoalError] = useState<string | null>(null);

  const metrics = data?.healthMetrics ?? [];
  const goals = data?.healthGoals;
  const latest = metrics[metrics.length - 1];

  // Interactive BMI Calculator state
  const [bmiWeight, setBmiWeight] = useState(String(latest?.weightKg ?? 58));
  const [bmiHeight, setBmiHeight] = useState(String(latest?.heightCm ?? 162));

  useEffect(() => {
    if (latest?.weightKg) setBmiWeight(String(latest.weightKg));
    if (latest?.heightCm) setBmiHeight(String(latest.heightCm));
  }, [latest?.weightKg, latest?.heightCm]);

  const [form, setForm] = useState({
    systolic: String(latest?.systolic ?? 120),
    diastolic: String(latest?.diastolic ?? 80),
    heartRate: String(latest?.heartRate ?? 74),
    weightKg: String(latest?.weightKg ?? 58),
    heightCm: String(latest?.heightCm ?? 162),
    bloodSugarMgDl: String(latest?.bloodSugarMgDl ?? 92),
    spo2Percent: String(latest?.spo2Percent ?? 98),
    temperatureC: String(latest?.temperatureC ?? 36.6),
    sleepHours: String(latest?.sleepHours ?? 7.5),
    sleepQuality: "Baik" as "Baik" | "Cukup" | "Kurang",
    exerciseMinutes: String(latest?.exerciseMinutes ?? 30),
    waterMl: String(latest?.waterMl ?? 2000),
    notes: "",
  });

  const [goalForm, setGoalForm] = useState({
    targetWeightKg: goals?.targetWeightKg ?? 56,
    dailyWaterMl: goals?.dailyWaterMl ?? 2200,
    dailyExerciseMinutes: goals?.dailyExerciseMinutes ?? 30,
    targetSleepHours: goals?.targetSleepHours ?? 7.5,
    reminderCheckupTime: goals?.reminderCheckupTime ?? "08:00",
    reminderEnabled: goals?.reminderEnabled ?? true,
  });

  useEffect(() => {
    if (goals) {
      setGoalForm({
        targetWeightKg: goals.targetWeightKg,
        dailyWaterMl: goals.dailyWaterMl,
        dailyExerciseMinutes: goals.dailyExerciseMinutes,
        targetSleepHours: goals.targetSleepHours,
        reminderCheckupTime: goals.reminderCheckupTime,
        reminderEnabled: goals.reminderEnabled,
      });
    }
  }, [goals]);

  const openLogModal = (overrideWeight?: string, overrideHeight?: string) => {
    setMetricError(null);
    setForm({
      systolic: String(latest?.systolic ?? 120),
      diastolic: String(latest?.diastolic ?? 80),
      heartRate: String(latest?.heartRate ?? 74),
      weightKg: overrideWeight ?? String(latest?.weightKg ?? 58),
      heightCm: overrideHeight ?? String(latest?.heightCm ?? 162),
      bloodSugarMgDl: String(latest?.bloodSugarMgDl ?? 92),
      spo2Percent: String(latest?.spo2Percent ?? 98),
      temperatureC: String(latest?.temperatureC ?? 36.6),
      sleepHours: String(latest?.sleepHours ?? 7.5),
      sleepQuality: latest?.sleepQuality ?? "Baik",
      exerciseMinutes: String(latest?.exerciseMinutes ?? 30),
      waterMl: String(latest?.waterMl ?? 2000),
      notes: "",
    });
    setShowLogModal(true);
  };

  const previewBmi = useMemo(() => {
    const w = Number(form.weightKg);
    const h = Number(form.heightCm);
    if (!w || !h) return "-";
    return (w / ((h / 100) ** 2)).toFixed(1);
  }, [form.weightKg, form.heightCm]);

  const calcBmiResult = useMemo(() => {
    const w = Number(bmiWeight);
    const h = Number(bmiHeight);
    if (!w || !h || h <= 0) return null;
    const val = Number((w / ((h / 100) ** 2)).toFixed(1));
    const minIdeal = Number((18.5 * ((h / 100) ** 2)).toFixed(1));
    const maxIdeal = Number((22.9 * ((h / 100) ** 2)).toFixed(1));
    return { val, minIdeal, maxIdeal, status: classifyBmi(val) };
  }, [bmiWeight, bmiHeight]);

  // Accurate date filtering by timeframe
  const series = useMemo(() => {
    const sorted = [...metrics].sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
    );
    const now = new Date();
    let cutoffMs = 0;
    if (timeframe === "today") {
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      cutoffMs = startToday;
    } else if (timeframe === "7d") {
      cutoffMs = now.getTime() - 7 * 86400_000;
    } else if (timeframe === "30d") {
      cutoffMs = now.getTime() - 30 * 86400_000;
    } else {
      cutoffMs = now.getTime() - 90 * 86400_000;
    }
    return sorted.filter((item) => new Date(item.recordedAt).getTime() >= cutoffMs);
  }, [metrics, timeframe]);

  const activeConfig = useMemo(
    () => METRIC_CONFIGS.find((c) => c.key === activeChart) ?? METRIC_CONFIGS[0],
    [activeChart]
  );

  const chartStats = useMemo(() => {
    const points = series
      .map((m) => ({
        metric: m,
        primary: activeConfig.getValue(m),
        secondary: activeConfig.getSecondary?.(m),
      }))
      .filter((p): p is { metric: HealthMetric; primary: number; secondary: number | undefined } =>
        typeof p.primary === "number" && !Number.isNaN(p.primary)
      );

    if (points.length === 0) {
      return {
        points: [],
        latestText: "-",
        averageText: "-",
        deltaText: "-",
        deltaPositive: null as boolean | null,
      };
    }

    const avgPrimary = points.reduce((acc, p) => acc + p.primary, 0) / points.length;
    const latestPoint = points[points.length - 1];
    const prevPoint = points.length > 1 ? points[points.length - 2] : null;
    const delta = prevPoint ? latestPoint.primary - prevPoint.primary : 0;

    let averageText = `${Number(avgPrimary.toFixed(1))} ${activeConfig.unit}`;
    if (activeConfig.key === "blood_pressure") {
      const secVals = points
        .map((p) => p.secondary)
        .filter((v): v is number => typeof v === "number");
      const avgSec = secVals.length
        ? Math.round(secVals.reduce((a, b) => a + b, 0) / secVals.length)
        : 80;
      averageText = `${Math.round(avgPrimary)}/${avgSec} mmHg`;
    }

    const deltaText =
      prevPoint === null
        ? "Titik pertama"
        : delta === 0
          ? "Stabil (0)"
          : `${delta > 0 ? "+" : ""}${Number(delta.toFixed(1))} ${activeConfig.unit}`;

    return {
      points,
      latestText: `${activeConfig.formatValue(latestPoint.metric)} ${
        activeConfig.key === "blood_pressure" || activeConfig.key === "spo2" || activeConfig.key === "sleep" || activeConfig.key === "activity"
          ? ""
          : activeConfig.unit
      }`.trim(),
      averageText,
      deltaText,
      deltaPositive: prevPoint === null ? null : delta >= 0,
    };
  }, [series, activeConfig]);

  // SVG coordinates computation
  const svgChart = useMemo(() => {
    const pts = chartStats.points;
    if (pts.length === 0) return null;
    const w = 640;
    const h = 210;
    const padX = 36;
    const padY = 26;
    const allNums = pts.flatMap((p) =>
      typeof p.secondary === "number" ? [p.primary, p.secondary] : [p.primary]
    );
    const minRaw = Math.min(...allNums);
    const maxRaw = Math.max(...allNums);
    const span = Math.max(4, (maxRaw - minRaw) * 1.25);
    const minVal = Math.max(0, minRaw - span * 0.12);
    const maxVal = minVal + span;

    const toX = (idx: number) =>
      pts.length === 1
        ? w / 2
        : padX + (idx / (pts.length - 1)) * (w - padX * 2);
    const toY = (val: number) =>
      h - padY - ((val - minVal) / (maxVal - minVal || 1)) * (h - padY * 2);

    const primaryCoords = pts.map((p, i) => ({
      x: toX(i),
      y: toY(p.primary),
      val: p.primary,
      date: formatDateId(p.metric.recordedAt).slice(0, 6),
    }));
    const secondaryCoords = pts.some((p) => typeof p.secondary === "number")
      ? pts.map((p, i) => ({
          x: toX(i),
          y: toY(p.secondary ?? p.primary),
          val: p.secondary ?? p.primary,
        }))
      : null;

    const primaryPath = primaryCoords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
    const areaPath =
      primaryCoords.length > 1
        ? `${primaryPath} L ${primaryCoords[primaryCoords.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${primaryCoords[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`
        : "";
    const secondaryPath = secondaryCoords
      ? secondaryCoords
          .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
          .join(" ")
      : "";

    return {
      w,
      h,
      padY,
      minVal: Number(minVal.toFixed(1)),
      maxVal: Number(maxVal.toFixed(1)),
      primaryCoords,
      secondaryCoords,
      primaryPath,
      areaPath,
      secondaryPath,
    };
  }, [chartStats.points]);

  const handleSaveMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    setMetricError(null);
    const sys = Number(form.systolic);
    const dia = Number(form.diastolic);
    const hr = Number(form.heartRate);
    const wt = Number(form.weightKg);
    const ht = Number(form.heightCm);
    const spo2 = Number(form.spo2Percent);
    const temp = Number(form.temperatureC);

    if (
      Number.isNaN(sys) || sys < 50 || sys > 260 ||
      Number.isNaN(dia) || dia < 30 || dia > 160 ||
      Number.isNaN(hr) || hr < 30 || hr > 240 ||
      Number.isNaN(wt) || wt <= 0 || wt > 400 ||
      Number.isNaN(ht) || ht < 40 || ht > 260 ||
      Number.isNaN(spo2) || spo2 < 50 || spo2 > 100 ||
      Number.isNaN(temp) || temp < 30 || temp > 45
    ) {
      const msg = "Mohon periksa kembali rentang nilai metrik kesehatan yang dimasukkan.";
      setMetricError(msg);
      notify(msg, "error");
      return;
    }

    setSavingMetric(true);
    try {
      await api.logHealthMetric({
        systolic: sys,
        diastolic: dia,
        heartRate: hr,
        weightKg: wt,
        heightCm: ht,
        bloodSugarMgDl: Number(form.bloodSugarMgDl),
        spo2Percent: spo2,
        temperatureC: temp,
        sleepHours: Number(form.sleepHours),
        sleepQuality: form.sleepQuality,
        exerciseMinutes: Number(form.exerciseMinutes),
        waterMl: Number(form.waterMl),
        notes: form.notes,
      });
      await refreshData();
      setShowLogModal(false);
      notify("Catatan kesehatan manual berhasil disimpan.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan metrik.";
      setMetricError(msg);
      notify(msg, "error");
    } finally {
      setSavingMetric(false);
    }
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setGoalError(null);
    if (goalForm.targetWeightKg <= 0 || goalForm.dailyWaterMl < 0 || goalForm.dailyExerciseMinutes < 0) {
      const msg = "Target berat badan, air putih, dan olahraga harus bernilai positif.";
      setGoalError(msg);
      return;
    }
    setSavingGoal(true);
    try {
      await api.updateHealthGoals(goalForm);
      await refreshData();
      setShowGoalModal(false);
      notify("Target & pengingat kesehatan diperbarui.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan target.";
      setGoalError(msg);
      notify(msg, "error");
    } finally {
      setSavingGoal(false);
    }
  };

  const handlePrintAnalytics = () => {
    notify("Menyiapkan laporan analitik kesehatan PDF untuk dicetak / disimpan...", "info");
    setTimeout(() => window.print(), 200);
  };

  const metricCards: Array<{
    label: string;
    value: string;
    unit: string;
    icon: React.ComponentType<{ className?: string }>;
    chartKey?: MetricChartKey;
  }> = [
    { label: "Tekanan Darah", value: `${latest?.systolic ?? "-"}/${latest?.diastolic ?? "-"}`, unit: "mmHg", icon: HeartPulse, chartKey: "blood_pressure" },
    { label: "Detak Jantung", value: `${latest?.heartRate ?? "-"}`, unit: "bpm", icon: Activity, chartKey: "heart_rate" },
    { label: "Berat / Tinggi", value: `${latest?.weightKg ?? "-"} kg`, unit: `${latest?.heightCm ?? "-"} cm`, icon: Scale, chartKey: "weight" },
    { label: "BMI Otomatis", value: `${latest?.bmi ?? "-"}`, unit: "kg/m²", icon: Target, chartKey: "bmi" },
    { label: "Gula Darah", value: `${latest?.bloodSugarMgDl ?? "-"}`, unit: "mg/dL", icon: Flame, chartKey: "blood_glucose" },
    { label: "Saturasi Oksigen", value: `${latest?.spo2Percent ?? "-"}`, unit: "% SpO2", icon: Wind, chartKey: "spo2" },
    { label: "Suhu Tubuh", value: `${latest?.temperatureC ?? "-"}`, unit: "°C", icon: Thermometer },
    { label: "Kualitas Tidur", value: `${latest?.sleepHours ?? "-"} jam`, unit: latest?.sleepQuality ?? "-", icon: Moon, chartKey: "sleep" },
    { label: "Aktivitas Fisik", value: `${latest?.exerciseMinutes ?? "-"}`, unit: "menit/hari", icon: Activity, chartKey: "activity" },
    { label: "Konsumsi Air Putih", value: `${latest?.waterMl ?? "-"}`, unit: "ml/hari", icon: Droplets },
  ];

  const timeframeLabels: Record<TimeframeOption, string> = {
    today: "Hari ini",
    "7d": "7 hari",
    "30d": "30 hari",
    "90d": "90 hari",
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
            Analitik Kesehatan & Vital
          </h1>
          <p className="text-xs sm:text-sm text-[#81909D]">
            Pemantauan grafik perkembangan, target pribadi, dan riwayat pengukuran manual
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handlePrintAnalytics}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[44px]"
          >
            <Download className="w-4 h-4 text-[#087E8B]" />
            <span>Unduh PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setGoalError(null);
              setShowGoalModal(true);
            }}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[44px]"
          >
            <BellRing className="w-4 h-4 text-[#087E8B]" />
            <span>Target Pribadi</span>
          </button>
          <button
            type="button"
            onClick={() => openLogModal()}
            className="px-4 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Manual</span>
          </button>
        </div>
      </div>

      {dataError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800 no-print">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={refreshData}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 shrink-0"
          >
            Muat Ulang
          </button>
        </div>
      )}

      {isLoadingData && metrics.length === 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
          <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
          <span>Memuat data kesehatan...</span>
        </div>
      )}

      {/* Latest Snapshot Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {metricCards.map((m) => {
          const Icon = m.icon;
          const isSelected = m.chartKey === activeChart;
          return (
            <button
              key={m.label}
              type="button"
              onClick={() => m.chartKey && setActiveChart(m.chartKey)}
              className={`text-left bg-white rounded-2xl border p-4 flex flex-col justify-between transition ${
                isSelected
                  ? "border-[#087E8B] ring-2 ring-[#087E8B]/15"
                  : "border-slate-200/80 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs text-[#81909D] font-medium">{m.label}</span>
                <Icon className="w-4 h-4 text-[#087E8B]" />
              </div>
              <div className="mt-2">
                <p className="text-lg font-bold text-[#173B4D] font-mono tabular-nums">
                  {m.value}
                </p>
                <p className="text-[11px] text-[#81909D]">{m.unit}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive 8-Metric Analytics & Timeframe Chart */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#173B4D]">
              Grafik Tren: {activeConfig.label}
            </h2>
            <p className="text-xs text-[#81909D]">
              Rentang {timeframeLabels[timeframe]} · Acuan: {activeConfig.targetHint}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F5F8FC] rounded-xl no-print">
            {(["today", "7d", "30d", "90d"] as TimeframeOption[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[34px] ${
                  timeframe === tf ? "bg-white text-[#087E8B] shadow-sm" : "text-[#81909D]"
                }`}
              >
                {timeframeLabels[tf]}
              </button>
            ))}
          </div>
        </div>

        {/* 8-Metric Selector Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print">
          {METRIC_CONFIGS.map((cfg) => (
            <button
              key={cfg.key}
              type="button"
              onClick={() => setActiveChart(cfg.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                activeChart === cfg.key
                  ? "bg-[#087E8B] text-white"
                  : "bg-[#F5F8FC] text-[#173B4D] hover:bg-[#E8F5F7]"
              }`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        {/* Summary KPI Strip for Selected Chart */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#F5F8FC] p-3.5">
            <p className="text-[11px] text-[#81909D]">Nilai Terakhir</p>
            <p className="text-base font-bold text-[#173B4D] font-mono tabular-nums mt-0.5">
              {chartStats.latestText}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F5F8FC] p-3.5">
            <p className="text-[11px] text-[#81909D]">Rata-rata ({timeframeLabels[timeframe]})</p>
            <p className="text-base font-bold text-[#087E8B] font-mono tabular-nums mt-0.5">
              {chartStats.averageText}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F5F8FC] p-3.5">
            <p className="text-[11px] text-[#81909D]">Perubahan Terakhir</p>
            <p className="text-base font-bold text-[#173B4D] font-mono tabular-nums mt-0.5 flex items-center gap-1">
              {chartStats.deltaPositive === true && (
                <TrendingUp className="w-4 h-4 text-[#087E8B]" />
              )}
              {chartStats.deltaPositive === false && (
                <TrendingDown className="w-4 h-4 text-emerald-600" />
              )}
              <span>{chartStats.deltaText}</span>
            </p>
          </div>
          <div className="rounded-2xl bg-[#F5F8FC] p-3.5">
            <p className="text-[11px] text-[#81909D]">Target Pribadi</p>
            <p className="text-xs font-semibold text-[#173B4D] mt-1">
              BB {goals?.targetWeightKg ?? 56} kg · Tidur {goals?.targetSleepHours ?? 7.5} jam ·{" "}
              {goals?.dailyExerciseMinutes ?? 30} mnt
            </p>
          </div>
        </div>

        {/* Interactive SVG Line Trend Graph */}
        {!svgChart ? (
          <EmptyState
            icon={<Activity className="w-6 h-6" />}
            title={`Belum Ada Pengukuran (${timeframeLabels[timeframe]})`}
            description="Catat metrik kesehatan secara manual untuk periode ini guna menampilkan grafik perkembangan vital Anda."
            actionLabel="Catat Manual Sekarang"
            onAction={() => openLogModal()}
          />
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgChart.w} ${svgChart.h}`}
              className="w-full min-w-[460px] h-52"
              role="img"
              aria-label={`Grafik ${activeConfig.label}`}
            >
              <defs>
                <linearGradient id="medicareAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#087E8B" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#13B8A6" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal guidelines */}
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y =
                  svgChart.padY + (1 - frac) * (svgChart.h - svgChart.padY * 2);
                return (
                  <line
                    key={frac}
                    x1={28}
                    y1={y}
                    x2={svgChart.w - 28}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {svgChart.areaPath && (
                <path d={svgChart.areaPath} fill="url(#medicareAreaGrad)" />
              )}

              {svgChart.secondaryPath && (
                <path
                  d={svgChart.secondaryPath}
                  fill="none"
                  stroke="#13B8A6"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                />
              )}

              <path
                d={svgChart.primaryPath}
                fill="none"
                stroke="#087E8B"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {svgChart.secondaryCoords?.map((c, idx) => (
                <circle
                  key={`sec-${idx}`}
                  cx={c.x}
                  cy={c.y}
                  r={4}
                  fill="#FFFFFF"
                  stroke="#13B8A6"
                  strokeWidth="2"
                />
              ))}

              {svgChart.primaryCoords.map((c, idx) => (
                <g key={`pri-${idx}`}>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={5}
                    fill="#FFFFFF"
                    stroke="#087E8B"
                    strokeWidth="2.5"
                  />
                  <text
                    x={c.x}
                    y={c.y - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#173B4D"
                  >
                    {c.val}
                  </text>
                  <text
                    x={c.x}
                    y={svgChart.h - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#81909D"
                  >
                    {c.date}
                  </text>
                </g>
              ))}
            </svg>
            {activeConfig.key === "blood_pressure" && (
              <div className="flex items-center justify-center gap-5 text-xs text-[#81909D] mt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-1 rounded-full bg-[#087E8B] inline-block" />
                  Sistolik (mmHg)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-1 rounded-full bg-[#13B8A6] inline-block" />
                  Diastolik (mmHg)
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive BMI Calculator */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 grid lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center gap-2 text-[#087E8B] font-bold text-sm">
            <Calculator className="w-4 h-4" />
            <span>Kalkulator BMI Interaktif</span>
          </div>
          <p className="text-xs text-[#81909D] leading-relaxed">
            Hitung Indeks Massa Tubuh Anda berdasarkan klasifikasi Asia-Pasifik (18.5–22.9 normal) dan simpan ke catatan berat badan.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold mb-1">Berat Badan (kg)</label>
              <input
                type="number"
                step="0.1"
                value={bmiWeight}
                onChange={(e) => setBmiWeight(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tinggi Badan (cm)</label>
              <input
                type="number"
                value={bmiHeight}
                onChange={(e) => setBmiHeight(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-wrap items-center justify-between gap-4 bg-[#F5F8FC] rounded-2xl p-4 sm:p-5">
          {calcBmiResult ? (
            <>
              <div>
                <p className="text-xs text-[#81909D]">Hasil Kalkulasi BMI</p>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-3xl font-bold font-mono tabular-nums text-[#173B4D]">
                    {calcBmiResult.val}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-xl border text-xs font-bold ${calcBmiResult.status.tone}`}
                  >
                    {calcBmiResult.status.label}
                  </span>
                </div>
                <p className="text-xs text-[#81909D] mt-1.5">
                  Rentang berat ideal untuk tinggi {bmiHeight} cm:{" "}
                  <strong className="text-[#173B4D] font-mono">
                    {calcBmiResult.minIdeal} – {calcBmiResult.maxIdeal} kg
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => openLogModal(bmiWeight, bmiHeight)}
                className="px-4 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold min-h-[42px] no-print"
              >
                Simpan Pengukuran Ini
              </button>
            </>
          ) : (
            <p className="text-xs text-[#81909D]">
              Masukkan berat dan tinggi badan yang valid untuk menghitung BMI.
            </p>
          )}
        </div>
      </div>

      {/* Measurement History Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#173B4D]">
              Riwayat Pengukuran ({series.length} Entri)
            </h2>
            <p className="text-xs text-[#81909D]">
              Catatan pengukuran vital pada rentang {timeframeLabels[timeframe]}
            </p>
          </div>
        </div>

        {series.length === 0 ? (
          <p className="text-xs text-[#81909D] py-4">
            Belum ada riwayat pengukuran pada periode waktu ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[#81909D]">
                  <th className="py-2.5 pr-3 font-semibold">Waktu</th>
                  <th className="py-2.5 px-3 font-semibold">TD (mmHg)</th>
                  <th className="py-2.5 px-3 font-semibold">Nadi</th>
                  <th className="py-2.5 px-3 font-semibold">BB / BMI</th>
                  <th className="py-2.5 px-3 font-semibold">Gula Darah</th>
                  <th className="py-2.5 px-3 font-semibold">SpO2</th>
                  <th className="py-2.5 px-3 font-semibold">Tidur</th>
                  <th className="py-2.5 px-3 font-semibold">Olahraga</th>
                  <th className="py-2.5 pl-3 font-semibold">Sumber</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...series].reverse().map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 text-[#173B4D] whitespace-nowrap">
                      {formatDateTimeId(m.recordedAt)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#173B4D]">
                      {m.systolic ?? "-"}/{m.diastolic ?? "-"}
                    </td>
                    <td className="py-2.5 px-3 font-mono">{m.heartRate ?? "-"} bpm</td>
                    <td className="py-2.5 px-3 font-mono">
                      {m.weightKg ?? "-"} kg / {m.bmi ?? "-"}
                    </td>
                    <td className="py-2.5 px-3 font-mono">{m.bloodSugarMgDl ?? "-"} mg/dL</td>
                    <td className="py-2.5 px-3 font-mono">{m.spo2Percent ?? "-"}%</td>
                    <td className="py-2.5 px-3 font-mono">{m.sleepHours ?? "-"} jam</td>
                    <td className="py-2.5 px-3 font-mono">{m.exerciseMinutes ?? "-"} mnt</td>
                    <td className="py-2.5 pl-3 text-[#81909D]">{m.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Honest Device Sync Prep Card (Google Health Connect & Apple Health) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F5F7] text-[#087E8B] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#173B4D]">
              Integrasi Google Health Connect & Apple Health (Disiapkan)
            </h3>
            <p className="text-xs text-[#81909D] mt-1 max-w-2xl leading-relaxed">
              Skema data telah siap menyinkronkan langkah, detak jantung, dan tidur dari perangkat wearable. Pada versi web browser saat ini, layanan sensor perangkat belum terhubung — silakan gunakan tombol <strong>Catat Manual</strong> agar data tetap akurat.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            notify(
              "Konektor Google Health Connect / Apple HealthKit memerlukan aplikasi native Android/iOS.",
              "info"
            )
          }
          className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] hover:bg-slate-50 min-h-[42px] shrink-0"
        >
          Cek Status Integrasi
        </button>
      </div>

      {/* Manual Log Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleSaveMetric}
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#173B4D]">Catat Metrik Kesehatan Manual</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Sistolik (mmHg)</label>
                <input
                  type="number"
                  value={form.systolic}
                  onChange={(e) => setForm((f) => ({ ...f, systolic: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Diastolik (mmHg)</label>
                <input
                  type="number"
                  value={form.diastolic}
                  onChange={(e) => setForm((f) => ({ ...f, diastolic: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Detak Jantung (bpm)</label>
                <input
                  type="number"
                  value={form.heartRate}
                  onChange={(e) => setForm((f) => ({ ...f, heartRate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Berat Badan (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.weightKg}
                  onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tinggi Badan (cm)</label>
                <input
                  type="number"
                  value={form.heightCm}
                  onChange={(e) => setForm((f) => ({ ...f, heightCm: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="bg-[#E8F5F7] rounded-xl px-3 py-2">
                <p className="text-[11px] text-[#81909D]">BMI Terhitung</p>
                <p className="text-sm font-bold text-[#087E8B] font-mono tabular-nums">
                  {previewBmi}
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gula Darah (mg/dL)</label>
                <input
                  type="number"
                  value={form.bloodSugarMgDl}
                  onChange={(e) => setForm((f) => ({ ...f, bloodSugarMgDl: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SpO2 (%)</label>
                <input
                  type="number"
                  value={form.spo2Percent}
                  onChange={(e) => setForm((f) => ({ ...f, spo2Percent: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Suhu Tubuh (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.temperatureC}
                  onChange={(e) => setForm((f) => ({ ...f, temperatureC: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tidur (Jam)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.sleepHours}
                  onChange={(e) => setForm((f) => ({ ...f, sleepHours: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Olahraga (Menit)</label>
                <input
                  type="number"
                  value={form.exerciseMinutes}
                  onChange={(e) => setForm((f) => ({ ...f, exerciseMinutes: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Air Putih (ml)</label>
                <input
                  type="number"
                  step="100"
                  value={form.waterMl}
                  onChange={(e) => setForm((f) => ({ ...f, waterMl: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>

            {metricError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{metricError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingMetric}
                onClick={() => setShowLogModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingMetric}
                className="px-5 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingMetric ? "Menyimpan..." : "Simpan Catatan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Goals & Reminder Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleSaveGoals}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#173B4D]">Target & Pengingat Pemeriksaan</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Target Berat (kg)</label>
                <input
                  type="number"
                  value={goalForm.targetWeightKg}
                  onChange={(e) =>
                    setGoalForm((g) => ({ ...g, targetWeightKg: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Target Air (ml/hari)</label>
                <input
                  type="number"
                  value={goalForm.dailyWaterMl}
                  onChange={(e) =>
                    setGoalForm((g) => ({ ...g, dailyWaterMl: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Olahraga (mnt/hari)</label>
                <input
                  type="number"
                  value={goalForm.dailyExerciseMinutes}
                  onChange={(e) =>
                    setGoalForm((g) => ({ ...g, dailyExerciseMinutes: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Target Tidur (jam)</label>
                <input
                  type="number"
                  step="0.5"
                  value={goalForm.targetSleepHours}
                  onChange={(e) =>
                    setGoalForm((g) => ({ ...g, targetSleepHours: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Jam Pengingat Cek</label>
                <input
                  type="time"
                  value={goalForm.reminderCheckupTime}
                  onChange={(e) =>
                    setGoalForm((g) => ({ ...g, reminderCheckupTime: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#173B4D]">
              <input
                type="checkbox"
                checked={goalForm.reminderEnabled}
                onChange={(e) =>
                  setGoalForm((g) => ({ ...g, reminderEnabled: e.target.checked }))
                }
              />
              <span>Aktifkan pengingat pemeriksaan rutin harian</span>
            </label>
            {goalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{goalError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingGoal}
                onClick={() => setShowGoalModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold disabled:opacity-50"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={savingGoal}
                className="px-4 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingGoal ? "Menyimpan..." : "Simpan Target"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
