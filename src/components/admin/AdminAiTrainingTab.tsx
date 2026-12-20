import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { AiTrainingConfig, AiTrainingRule } from '../../types';
import { formatDateTime, toBnDigits } from '../../utils/format';

const QUICK_PROMPTS = [
  'এখন থেকে ডেলিভারি চার্জ ঢাকার ভেতরে ৯০ টাকা এবং ঢাকার বাইরে ১৫০ টাকা বলবে।',
  'সব ইউজারকে জানাবে এখন আমাদের সব প্রোডাক্টে বিশেষ ঈদ অফার চলছে।',
  'কেউ গুরুত্বপূর্ণ প্রোডাক্ট অর্ডার করলে ক্রেতাকে অর্ডার কনফার্ম করার নিয়ম সুন্দরভাবে বুঝিয়ে বলবে।',
];

export function AdminAiTrainingTab() {
  const { apiFetch, showToast } = useAuth();
  const [config, setConfig] = useState<AiTrainingConfig>({ rules: [], chatHistory: [], updatedAt: Date.now() });
  const [loading, setLoading] = useState(true);

  // Chat training state
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Manual rules state
  const [newRuleText, setNewRuleText] = useState('');
  const [savingRules, setSavingRules] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRuleText, setEditingRuleText] = useState('');

  const loadTrainingConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ config: AiTrainingConfig }>('/api/admin/ai-training');
      if (res?.config) {
        setConfig(res.config);
      }
    } catch (err: any) {
      showToast(err?.message || 'এআই ট্রেনিং তথ্য লোড করা যায়নি।', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadTrainingConfig();
  }, [loadTrainingConfig]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [config.chatHistory.length, sendingChat]);

  const persistRules = async (nextRules: AiTrainingRule[], successMsg: string) => {
    setSavingRules(true);
    try {
      const res = await apiFetch<{ config: AiTrainingConfig }>('/api/admin/ai-training/rules', {
        method: 'PUT',
        body: JSON.stringify({ rules: nextRules }),
      });
      if (res?.config) setConfig(res.config);
      showToast(successMsg, 'success');
    } catch (err: any) {
      showToast(err?.message || 'রুলস সংরক্ষণ করা যায়নি।', 'error');
    } finally {
      setSavingRules(false);
    }
  };

  const handleSendChat = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const text = (overrideText ?? chatInput).trim();
    if (!text || sendingChat) return;

    if (!overrideText) setChatInput('');
    setSendingChat(true);
    try {
      const res = await apiFetch<{
        config: AiTrainingConfig;
        addedRules: AiTrainingRule[];
      }>('/api/admin/ai-training/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      if (res?.config) setConfig(res.config);
      if (res?.addedRules && res.addedRules.length > 0) {
        showToast(`MiNi Ai ${toBnDigits(res.addedRules.length)}টি নতুন নিয়ম মেমোরিতে সেভ করেছে!`, 'success');
      }
    } catch (err: any) {
      if (!overrideText) setChatInput(text);
      showToast(err?.message || 'MiNi Ai-এর সাথে যোগাযোগ করা যায়নি।', 'error');
    } finally {
      setSendingChat(false);
    }
  };

  const handleAddManualRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newRuleText.trim();
    if (!clean) return;
    const nextRule: AiTrainingRule = {
      id: `rule-${Date.now().toString(36)}`,
      instruction: clean,
      source: 'manual',
      isActive: true,
      createdAt: Date.now(),
    };
    setNewRuleText('');
    await persistRules([...config.rules, nextRule], 'নতুন রুলস যুক্ত ও সক্রিয় করা হয়েছে!');
  };

  const handleSaveEditRule = async (ruleId: string) => {
    const clean = editingRuleText.trim();
    if (!clean) return;
    const next = config.rules.map((r) => (r.id === ruleId ? { ...r, instruction: clean } : r));
    setEditingRuleId(null);
    setEditingRuleText('');
    await persistRules(next, 'রুলস আপডেট করা হয়েছে।');
  };

  const handleToggleRule = async (ruleId: string) => {
    const next = config.rules.map((r) => (r.id === ruleId ? { ...r, isActive: !r.isActive } : r));
    await persistRules(next, 'রুলস স্ট্যাটাস আপডেট হয়েছে।');
  };

  const handleDeleteRule = async (ruleId: string) => {
    const next = config.rules.filter((r) => r.id !== ruleId);
    await persistRules(next, 'রুলস মুছে ফেলা হয়েছে।');
  };

  const handleClearChat = async () => {
    try {
      const res = await apiFetch<{ config: AiTrainingConfig; message: string }>('/api/admin/ai-training/chat', {
        method: 'DELETE',
      });
      if (res?.config) setConfig(res.config);
      showToast(res?.message || 'চ্যাট ইতিহাস পরিষ্কার করা হয়েছে।', 'info');
    } catch (err: any) {
      showToast(err?.message || 'চ্যাট ইতিহাস মুছা যায়নি।', 'error');
    }
  };

  const activeCount = config.rules.filter((r) => r.isActive).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-[#C8FA50]/25 bg-gradient-to-r from-[#0D1322] via-[#101428] to-[#17112B]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C8FA50]">
              <Bot className="w-4 h-4" />
              <span>MiNi Ai অ্যাডমিন ট্রেনিং ও মেমোরি</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              MiNi Ai-কে আপনার নতুন নিয়ম, দাম ও তথ্য শেখান
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              এখানে চ্যাট করলে MiNi Ai আপনাকে <strong>অ্যাডমিন</strong> হিসেবে চিনবে। আপনি চ্যাটে যা শেখাবেন তা স্বয়ংক্রিয়ভাবে ওর মেমোরিতে স্থায়ীভাবে সেভ হবে (অথবা ডান পাশের বক্সে সরাসরি নতুন রুলস লিখে যোগ করতে পারেন)। সেভ করা সব সক্রিয় নিয়ম অনুযায়ী ও সব ক্রেতা ও সেলারদের সাথে কথা বলবে।
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#C8FA50]/15 border border-[#C8FA50]/40 text-xs font-bold text-[#C8FA50]">
              <ShieldCheck className="w-4 h-4" />
              Admin Mode সক্রিয়
            </span>
            <span className="px-3.5 py-2 rounded-full bg-purple-500/20 border border-purple-400/35 text-xs font-bold text-purple-200">
              সক্রিয় নিয়ম: {toBnDigits(activeCount)} টি
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="glass-card rounded-3xl p-10 text-center text-sm text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#C8FA50]" />
          এআই ট্রেনিং প্যানেল লোড হচ্ছে...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Interactive Admin Training Chat */}
          <div className="lg:col-span-7 glass-card rounded-3xl overflow-hidden flex flex-col border border-white/12">
            <div className="px-5 py-3.5 border-b border-white/10 bg-[#0A0D16] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#C8FA50]/15 border border-[#C8FA50]/40 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-[#C8FA50]" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">চ্যাটের মাধ্যমে MiNi Ai ট্রেনিং</div>
                  <div className="text-[11px] text-emerald-300">অ্যাডমিন হিসেবে সরাসরি কথা বলুন</div>
                </div>
              </div>
              {config.chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="px-3 py-1.5 rounded-full bg-white/5 border border-white/15 text-[11px] font-semibold text-slate-300 hover:text-rose-300 hover:border-rose-400/40"
                >
                  চ্যাট ক্লিয়ার করুন
                </button>
              )}
            </div>

            {/* Chat Feed */}
            <div ref={chatScrollRef} className="h-[390px] sm:h-[440px] overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#07090F]">
              {config.chatHistory.length === 0 ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 max-w-[90%]">
                    <div className="w-8 h-8 rounded-full bg-[#C8FA50]/15 border border-[#C8FA50]/35 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-[#C8FA50]" />
                    </div>
                    <div className="rounded-2xl rounded-tl-sm bg-[#121726] border border-white/10 p-3.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
                      আসসালামু আলাইকুম অ্যাডমিন স্যার! আমি আপনার MiNi Ai। নতুন কোনো ডেলিভারি চার্জ, অফার, মূল্য পরিবর্তন বা নিয়ম আমাকে এখানে লিখে দিন—আমি সাথে সাথে শিখে আমার মেমোরিতে সেভ করে নেব এবং সকল ইউজারকে সেভাবেই উত্তর দেব।
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="text-[11px] font-semibold text-slate-400">দ্রুত ট্রেনিং উদাহরণ (ক্লিক করে চেষ্টা করুন):</div>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_PROMPTS.map((qp, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSendChat(undefined, qp)}
                          className="text-left px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-[#C8FA50]/50 text-xs text-slate-200 transition-colors"
                        >
                          <Sparkles className="w-3 h-3 text-[#C8FA50] inline mr-1.5" />
                          {qp}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                config.chatHistory.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'admin' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl p-3.5 space-y-2 ${
                        m.role === 'admin'
                          ? 'rounded-tr-sm bg-gradient-to-br from-[#C8FA50] to-[#A3E635] text-[#090B10]'
                          : 'rounded-tl-sm bg-[#121726] border border-white/10 text-slate-100'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                        {m.role === 'admin' ? 'আপনি (Admin)' : '🤖 MiNi Ai'} · {formatDateTime(m.createdAt)}
                      </div>
                      <div className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">{m.text}</div>

                      {m.role === 'ai' && Array.isArray(m.learnedRules) && m.learnedRules.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1.5">
                          <div className="text-[11px] font-bold text-[#C8FA50] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            মেমোরিতে সংরক্ষিত হয়েছে:
                          </div>
                          {m.learnedRules.map((lr, idx) => (
                            <div
                              key={idx}
                              className="text-[11px] px-2.5 py-1.5 rounded-lg bg-[#C8FA50]/10 border border-[#C8FA50]/30 text-slate-100"
                            >
                              {lr}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {sendingChat && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-tl-sm bg-[#121726] border border-white/10 px-4 py-3 text-xs text-slate-300 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#C8FA50]" />
                    MiNi Ai আপনার নির্দেশনা শিখছে...
                  </div>
                </div>
              )}
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSendChat} className="p-3.5 border-t border-white/10 bg-[#0A0D16] flex items-center gap-2.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="MiNi Ai-কে নতুন নিয়ম, চার্জ বা তথ্য লিখে বোঝান..."
                disabled={sendingChat}
                className="flex-1 px-4 py-2.5 text-sm bg-[#06080E] border border-white/15 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-[#C8FA50]"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl glow-lime-btn text-xs sm:text-sm font-bold disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                পাঠান
              </button>
            </form>
          </div>

          {/* Right: Saved Rules & Manual "New Rules" List */}
          <div className="lg:col-span-5 glass-card rounded-3xl p-5 space-y-4 border border-white/12">
            <div>
              <h3 className="text-base font-bold text-white">নতুন রুলস ও সংরক্ষিত মেমোরি</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                চ্যাট থেকে শেখা নিয়মগুলো এখানে দেখাবে। চাইলে সরাসরি নিজেও নতুন রুলস লিখতে বা পুরোনো রুলস বদলাতে পারবেন।
              </p>
            </div>

            {/* Direct Manual New Rule Form */}
            <form onSubmit={handleAddManualRule} className="space-y-2.5">
              <textarea
                rows={3}
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                placeholder="নতুন রুলস লিখুন (যেমন: ঢাকার ভেতরে ডেলিভারি চার্জ ৭০ এর বদলে ৯০ টাকা হয়েছে, বা রিটার্ন পলিসি ইত্যাদি)..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#080A11] border border-white/15 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-[#C8FA50]"
              />
              <button
                type="submit"
                disabled={savingRules || !newRuleText.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full glow-purple-btn text-xs font-bold disabled:opacity-50"
              >
                <Plus className="w-4 h-4 text-[#C8FA50]" />
                নতুন রুলস সেভ করুন
              </button>
            </form>

            {/* Rules List */}
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {config.rules.length === 0 ? (
                <div className="rounded-2xl bg-[#0A0D16] border border-white/10 p-5 text-center text-xs text-slate-400">
                  এখনো কোনো আলাদা রুলস সেভ করা হয়নি। বাম পাশের চ্যাটে অথবা উপরের বক্সে আপনার প্রথম রুলস যোগ করুন।
                </div>
              ) : (
                [...config.rules].reverse().map((rule) => (
                  <div
                    key={rule.id}
                    className={`rounded-2xl p-3.5 border space-y-2.5 transition-colors ${
                      rule.isActive
                        ? 'bg-[#0B0E17] border-white/15'
                        : 'bg-[#080A11]/60 border-white/5 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          rule.source === 'chat'
                            ? 'bg-[#C8FA50]/15 text-[#C8FA50] border border-[#C8FA50]/30'
                            : 'bg-purple-500/20 text-purple-200 border border-purple-400/30'
                        }`}
                      >
                        {rule.source === 'chat' ? 'চ্যাট থেকে শেখা' : 'ম্যানুয়াল রুলস'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingRules}
                          onClick={() => handleToggleRule(rule.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            rule.isActive
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-white/5 text-slate-400 border border-white/10'
                          }`}
                        >
                          {rule.isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {rule.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingRuleId === rule.id) {
                              setEditingRuleId(null);
                            } else {
                              setEditingRuleId(rule.id);
                              setEditingRuleText(rule.instruction);
                            }
                          }}
                          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:border-purple-400/50"
                          title="এডিট"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={savingRules}
                          onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          title="মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {editingRuleId === rule.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editingRuleText}
                          onChange={(e) => setEditingRuleText(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-[#06080E] border border-[#C8FA50]/40 rounded-xl text-white focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingRules}
                            onClick={() => handleSaveEditRule(rule.id)}
                            className="px-3 py-1.5 rounded-lg glow-lime-btn text-[11px] font-bold"
                          >
                            সংরক্ষণ
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRuleId(null)}
                            className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-[11px] text-slate-300"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">{rule.instruction}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
