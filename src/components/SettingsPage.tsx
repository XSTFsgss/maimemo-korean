import React, { useRef, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Check,
  CloudUpload,
  Copy,
  Download,
  FileJson,
  Globe,
  Monitor,
  Moon,
  RotateCcw,
  Sliders,
  Sun,
  Tv,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  LearningStore,
  ThemeMode,
  VideoStrategy,
  VocabTrack,
} from '../store/useLearningStore';
import { downloadJsonBackup } from '../utils/downloads';
import {
  downloadReminderIcs,
  isNotificationSupported,
  requestNotificationPermission,
  sendStudyNotification,
} from '../utils/reminder';
import { speakKorean } from '../utils/tts';

interface SettingsPageProps {
  store: LearningStore;
  onOpenDownload: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  store,
  onOpenDownload,
}) => {
  const {
    state,
    builtinVocabCount,
    builtinBaseCount,
    builtinTopik4Count,
    customVocabCount,
    updateSettings,
    resetMastered,
    exportBackup,
    exportSyncCode,
    importBackup,
    importSyncCode,
    showToast,
  } = store;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [syncInput, setSyncInput] = useState('');
  const [copiedSync, setCopiedSync] = useState(false);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopySyncCode = async () => {
    const code = exportSyncCode();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedSync(true);
      showToast('跨设备同步口令已复制到剪贴板！在平板/手机粘贴即可同步');
      setTimeout(() => setCopiedSync(false), 2500);
    } catch {
      setSyncInput(code);
      showToast('已将同步口令填入下方输入框，请全选复制');
    }
  };

  const handleRestoreSyncCode = () => {
    if (importSyncCode(syncInput)) {
      setSyncInput('');
    }
  };

  const handleToggleReminder = async () => {
    const next = !state.settings.reminderEnabled;
    updateSettings({ reminderEnabled: next });
    if (next && isNotificationSupported()) {
      const perm = await requestNotificationPermission();
      if (perm === 'granted') {
        sendStudyNotification(
          '墨墨韩语 · 每日学习提醒已开启',
          `每天 ${state.settings.reminderTime} 提醒你打卡背词与听读！`
        );
        showToast(`已开启每日 ${state.settings.reminderTime} 学习提醒`);
      } else {
        showToast('已开启站内定时提醒（也可点右侧导出 .ics 添加到系统日历）');
      }
    } else if (!next) {
      showToast('已关闭每日学习提醒');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="pt-1">
        <h1 className="text-lg font-bold text-[#1F2329] dark:text-white">
          学习设置、同步与提醒
        </h1>
        <p className="text-xs text-[#8F959E]">
          跨设备同步口令防丢进度 · 每日定时学习提醒 · 词库赛道与语速偏好
        </p>
      </div>

      {/* Prominent Top 2-Column Cards on Desktop/Y700: Cross-Device Sync + Daily Reminder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card A: Prominent Cross-Device Sync & Backup (NOT hidden inside DownloadModal!) */}
        <div className="rounded-2xl bg-white p-4 shadow-card border border-momo-200/80 space-y-3 dark:border-momo-900/60 dark:bg-[#1B2026]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-momo-700 dark:text-momo-300">
              <CloudUpload className="h-4 w-4 text-momo-500" />
              跨设备同步与进度防丢失备份
            </div>
            <span className="rounded-full bg-momo-50 px-2 py-0.5 text-[10px] font-semibold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
              手机 / Y700 平板 / 电脑互通
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-[#646A73] dark:text-[#9AA3AE]">
            数据保存在当前浏览器本地，清理缓存前请先复制「同步口令」或导出 JSON 文件，换设备一秒无损恢复。
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleCopySyncCode}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 py-2.5 px-3 text-xs font-semibold text-white transition hover:bg-momo-600"
            >
              {copiedSync ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSync ? '已复制同步口令 ✓' : '一键复制同步口令'}
            </button>

            <button
              type="button"
              onClick={() => {
                downloadJsonBackup(exportBackup());
                showToast('已导出完整 JSON 进度备份文件');
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-momo-200 bg-momo-50 py-2.5 px-3 text-xs font-semibold text-momo-700 transition hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
            >
              <FileJson className="h-3.5 w-3.5" />
              导出 JSON 文件
            </button>
          </div>

          <div className="space-y-2 pt-1 border-t border-[#F0F2F5] dark:border-[#28303A]">
            <textarea
              rows={2}
              value={syncInput}
              onChange={(e) => setSyncInput(e.target.value)}
              placeholder="从另一台设备复制 MOMO1:... 同步口令粘贴到此处恢复..."
              className="w-full rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-3 py-2 text-xs text-[#1F2329] outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!syncInput.trim()}
                onClick={handleRestoreSyncCode}
                className="flex-1 rounded-xl bg-[#1F2329] py-2 text-xs font-semibold text-white transition hover:bg-momo-600 disabled:opacity-40 dark:bg-momo-600"
              >
                用口令恢复进度
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1E8] bg-white px-3 py-2 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
              >
                <Upload className="h-3.5 w-3.5" />
                导入 JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Card B: Daily Learning Reminder + Calendar .ics Export */}
        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1F2329] dark:text-white">
              <Bell className="h-4 w-4 text-momo-500" />
              每日学习提醒
            </div>
            <button
              type="button"
              onClick={handleToggleReminder}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                state.settings.reminderEnabled
                  ? 'bg-momo-500'
                  : 'bg-[#D5DAE0] dark:bg-[#323B47]'
              }`}
              aria-label="切换每日学习提醒"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  state.settings.reminderEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-[#646A73] dark:text-[#9AA3AE]">
            每天到点若还有未完成的单词或视频，会在首页顶部醒目提醒并尝试发送浏览器通知；推荐顺手导入系统日历（关闭浏览器也能准时响铃）。
          </p>

          <div className="flex items-center justify-between rounded-xl bg-[#FAFBFD] px-3.5 py-2.5 border border-[#ECEFF2] dark:bg-[#14181D] dark:border-[#28303A]">
            <span className="text-xs font-medium text-[#1F2329] dark:text-white">
              每日提醒时间
            </span>
            <input
              type="time"
              value={state.settings.reminderTime}
              onChange={(e) => updateSettings({ reminderTime: e.target.value })}
              className="rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1 text-sm font-bold text-momo-600 outline-none focus:border-momo-500 dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-momo-400"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              downloadReminderIcs(
                state.settings.reminderTime,
                window.location.origin + window.location.pathname
              );
              showToast(`已生成每日 ${state.settings.reminderTime} 日历提醒文件（.ics），点开即可写入系统日历`);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-momo-200 bg-momo-50 py-2.5 px-3 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
          >
            <CalendarPlus className="h-4 w-4" />
            添加到平板/手机系统日历（下载每日循环 .ics）
          </button>
        </div>
      </div>

      {/* Group 1 & 2 Side by Side on Desktop */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Group 1: Word Study Plan */}
        <div className="rounded-2xl bg-white shadow-card border border-[#ECEFF2] overflow-hidden dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center gap-2 border-b border-[#F0F2F5] px-4 py-3 text-xs font-bold text-[#646A73] dark:border-[#28303A] dark:text-[#9AA3AE]">
            <Sliders className="h-3.5 w-3.5 text-momo-500" />
            抗遗忘单词计划
          </div>

          <div className="divide-y divide-[#F0F2F5] dark:divide-[#28303A]">
            <div className="flex items-center justify-between gap-2 px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-[#1F2329] dark:text-white">
                  每日新词赛道
                </div>
                <div className="text-xs text-[#8F959E]">
                  可先攻克核心基础 {builtinBaseCount.toLocaleString()} 词，或专攻 TOPIK 4
                </div>
              </div>
              <select
                value={state.settings.vocabTrack}
                onChange={(e) =>
                  updateSettings({ vocabTrack: e.target.value as VocabTrack })
                }
                className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
              >
                <option value="all">
                  全部词库 (内置 {builtinVocabCount.toLocaleString()}
                  {customVocabCount > 0 ? ` + 自建 ${customVocabCount}` : ''})
                </option>
                <option value="base">
                  核心基础 ({builtinBaseCount.toLocaleString()})
                </option>
                <option value="topik4">
                  TOPIK 4 ({builtinTopik4Count.toLocaleString()})
                </option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-[#1F2329] dark:text-white">
                  每天新词量
                </div>
                <div className="text-xs text-[#8F959E]">按词书优先级安排每日新词</div>
              </div>
              <select
                value={state.settings.dailyNew}
                onChange={(e) => updateSettings({ dailyNew: Number(e.target.value) })}
                className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
              >
                {[5, 10, 15, 20, 30, 50, 80, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} 词 / 天
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-[#1F2329] dark:text-white">
                  每日复习上限
                </div>
                <div className="text-xs text-[#8F959E]">
                  当前错题本共 {state.hard.length} 词
                </div>
              </div>
              <select
                value={state.settings.dailyReview}
                onChange={(e) => updateSettings({ dailyReview: Number(e.target.value) })}
                className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
              >
                {[5, 10, 15, 20, 30, 50].map((n) => (
                  <option key={n} value={n}>
                    {n} 词 / 天
                  </option>
                ))}
                <option value={9999}>全部复习</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-[#1F2329] dark:text-white">
                  连续认识几次算已掌握
                </div>
                <div className="text-xs text-[#8F959E]">达标后自动斩词</div>
              </div>
              <select
                value={state.settings.masteryThreshold}
                onChange={(e) =>
                  updateSettings({ masteryThreshold: Number(e.target.value) })
                }
                className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
              >
                {[2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    连续 {n} 次
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Group 2 & 3 Combined: Video + Audio + Theme */}
        <div className="space-y-4">
          <div className="rounded-2xl bg-white shadow-card border border-[#ECEFF2] overflow-hidden dark:border-[#28303A] dark:bg-[#1B2026]">
            <div className="flex items-center gap-2 border-b border-[#F0F2F5] px-4 py-3 text-xs font-bold text-[#646A73] dark:border-[#28303A] dark:text-[#9AA3AE]">
              <Tv className="h-3.5 w-3.5 text-momo-500" />
              每日 B站视频计划
            </div>

            <div className="divide-y divide-[#F0F2F5] dark:divide-[#28303A]">
              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <span className="text-sm font-medium text-[#1F2329] dark:text-white">
                  每日随机短句数量
                </span>
                <select
                  value={state.settings.dailySentenceTarget}
                  onChange={(e) =>
                    updateSettings({ dailySentenceTarget: Number(e.target.value) })
                  }
                  className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
                >
                  {[3, 5, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n} 句 / 天
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <span className="text-sm font-medium text-[#1F2329] dark:text-white">
                  每日视频目标
                </span>
                <select
                  value={state.settings.dailyVideoTarget}
                  onChange={(e) =>
                    updateSettings({ dailyVideoTarget: Number(e.target.value) })
                  }
                  className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
                >
                  {[2, 4, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      每天 {n} 个
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <span className="text-sm font-medium text-[#1F2329] dark:text-white">
                  排课策略
                </span>
                <select
                  value={state.settings.videoStrategy}
                  onChange={(e) =>
                    updateSettings({ videoStrategy: e.target.value as VideoStrategy })
                  }
                  className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
                >
                  <option value="balanced">2 艺率 + 2 小鱼均衡</option>
                  <option value="yishuai">优先韩国人艺率</option>
                  <option value="xiaoyu">优先小鱼03Y0</option>
                  <option value="shortest">短时长优先</option>
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white shadow-card border border-[#ECEFF2] overflow-hidden dark:border-[#28303A] dark:bg-[#1B2026]">
            <div className="flex items-center gap-2 border-b border-[#F0F2F5] px-4 py-3 text-xs font-bold text-[#646A73] dark:border-[#28303A] dark:text-[#9AA3AE]">
              <Volume2 className="h-3.5 w-3.5 text-momo-500" />
              发音与外观主题
            </div>

            <div className="divide-y divide-[#F0F2F5] dark:divide-[#28303A]">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium text-[#1F2329] dark:text-white">
                  自动朗读韩语发音
                </span>
                <button
                  type="button"
                  onClick={() => updateSettings({ autoSpeak: !state.settings.autoSpeak })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    state.settings.autoSpeak ? 'bg-momo-500' : 'bg-[#D5DAE0] dark:bg-[#323B47]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      state.settings.autoSpeak ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium text-[#1F2329] dark:text-white">
                  韩语朗读语速
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={state.settings.speechRate}
                    onChange={(e) =>
                      updateSettings({ speechRate: Number(e.target.value) })
                    }
                    className="rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-momo-600 outline-none dark:border-[#2C3540] dark:bg-[#14181D] dark:text-momo-400"
                  >
                    <option value={0.65}>0.65x 慢速</option>
                    <option value={0.85}>0.85x 适中</option>
                    <option value={1.0}>1.0x 原速</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      speakKorean('안녕하세요', {
                        rate: state.settings.speechRate,
                        onToast: showToast,
                      })
                    }
                    className="rounded-lg bg-momo-50 px-2.5 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                  >
                    试听
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium text-[#1F2329] dark:text-white">
                  界面外观
                </span>
                <div className="flex rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#14181D]">
                  {(
                    [
                      { id: 'light', label: '浅色', icon: Sun },
                      { id: 'dark', label: '黑夜', icon: Moon },
                      { id: 'system', label: '跟随', icon: Monitor },
                    ] as { id: ThemeMode; label: string; icon: React.ElementType }[]
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateSettings({ theme: id })}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        state.settings.theme === id
                          ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                          : 'text-[#646A73] dark:text-[#9AA3AE]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Offline Download Center + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
        <button
          type="button"
          onClick={onOpenDownload}
          className="inline-flex items-center gap-1.5 rounded-xl bg-momo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-momo-600"
        >
          <Download className="h-4 w-4" />
          打开离线导出与下载中心（CSV / Anki / 打印本）
        </button>

        <button
          type="button"
          onClick={resetMastered}
          disabled={state.mastered.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/50 px-4 py-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
        >
          <RotateCcw className="h-4 w-4" />
          重置已掌握 ({state.mastered.length})
        </button>
      </div>

      {/* China Mainland Access & Tablet Note */}
      <div className="rounded-2xl bg-[#EEF7F4] p-4 text-xs text-[#2B5A4C] dark:bg-[#162420] dark:text-[#86C7B3]">
        <div className="flex items-center gap-1.5 font-bold">
          <Globe className="h-4 w-4 text-momo-600 dark:text-momo-400" />
          中国大陆直连 · 离线可用 · 8.8 英寸小平板适配（拯救者 Y700 等）
        </div>
        <p className="mt-1.5 leading-relaxed opacity-90">
          全站内置 {builtinVocabCount.toLocaleString()} 张不重复义项词卡（核心基础 {builtinBaseCount.toLocaleString()} + TOPIK 4 {builtinTopik4Count.toLocaleString()}
          {customVocabCount > 0 ? `，另含自建 ${customVocabCount} 词` : ''}）与 80 讲完整语法，零海外 CDN 依赖；支持手机、联想拯救者 Y700 竖屏/横屏双栏分屏与桌面宽屏布局。
        </p>
      </div>
    </div>
  );
};
