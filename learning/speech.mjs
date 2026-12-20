/**
 * High-quality French pronunciation engine:
 * 1. For single words: tries authentic native French recordings from Wiktionnaire /
 *    Lingua Libre (CC BY-SA) via a single CORS MediaWiki API request, with codec
 *    compatibility checks and in-memory caching.
 * 2. For sentences, offline mode, or instant fallback: ranks available browser / OS
 *    French voices, prioritizing neural & Apple Premium/Enhanced voices while
 *    excluding legacy novelty/robotic voices (Eddy, Flo, Grandma, Rocko, etc.).
 */

const NOVELTY_VOICE_RE = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|jacques|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const PREMIUM_VOICE_RE = /\b(premium|siri)\b/i;
const ENHANCED_VOICE_RE = /\b(enhanced|am[eé]lior[eé]e?)\b/i;
const NEURAL_VOICE_RE = /(google fran|natural|neural|online)/i;
const NATURAL_NAME_RE = /\b(audrey|aur[eé]lie|thomas|am[eé]lie|marie|daniel|pauline|nicolas|chlo[eé]|denise|henri|alain|brigitte|celeste|claude|coralie|eloi|henri|jerome|josephine|maurice|yves)\b/i;

const SINGLE_WORD_RE = /^[A-Za-zÀ-ÖØ-öø-ÿŒœÆæ'-]{1,40}$/u;

export function scoreFrenchVoice(voice) {
  if (!voice || !/^fr(?:[-_]|$)/i.test(String(voice.lang || ''))) return -999;
  const name = String(voice.name || '');
  const lang = String(voice.lang || '');
  let score = 0;

  if (NOVELTY_VOICE_RE.test(name)) score -= 500;
  if (PREMIUM_VOICE_RE.test(name)) score += 140;
  else if (ENHANCED_VOICE_RE.test(name)) score += 120;
  else if (NEURAL_VOICE_RE.test(name)) score += 105;
  else if (NATURAL_NAME_RE.test(name)) score += 70;
  else score += 20;

  if (/^fr[-_](FR|CH)$/i.test(lang)) score += 18;
  else if (/^fr[-_]BE$/i.test(lang)) score += 8;
  else if (/^fr[-_]CA$/i.test(lang)) score += 3;

  // Slightly prefer local voices only when quality tier is equal.
  if (voice.localService) score += 2;
  return score;
}

export function pickBestFrenchVoice(voices) {
  const french = (voices || []).filter((v) => v && /^fr(?:[-_]|$)/i.test(String(v.lang || '')));
  if (!french.length) return null;
  const ranked = [...french].sort((a, b) => scoreFrenchVoice(b) - scoreFrenchVoice(a));
  return ranked[0];
}

export function pickBestNativeAudio(entries, codecSupport = { ogg: true, wav: true, mp3: true }) {
  const scored = [];
  for (const item of entries || []) {
    const title = String(item?.title || '');
    const url = String(item?.url || '');
    if (!title || !url) continue;
    const extMatch = url.match(/\.(wav|mp3|m4a|ogg|oga)(?:$|\?)/i);
    if (!extMatch) continue;
    const ext = extMatch[1].toLowerCase();
    if ((ext === 'ogg' || ext === 'oga') && !codecSupport.ogg) continue;
    if (ext === 'wav' && !codecSupport.wav) continue;
    if ((ext === 'mp3' || ext === 'm4a') && !codecSupport.mp3) continue;

    // Strip "Fichier:" / "File:" prefix
    const clean = title.replace(/^(?:Fichier|File):/i, '');
    const isLinguaFrench = /^LL-Q150\s*\(fra\)/i.test(clean);
    const isWiktFrench = /^Fr[-_ ]/i.test(clean);
    if (!isLinguaFrench && !isWiktFrench) continue;

    let score = isLinguaFrench ? 100 : 70;
    if (/(paris|lyon|france|suisse|ch|gen[eè]ve|lausanne)/i.test(clean)) score += 15;
    if (/(qu[eé]bec|canada|montr[eé]al|belgique)/i.test(clean)) score -= 8;
    if (ext === 'mp3' || ext === 'm4a') score += 8;
    else if (ext === 'ogg' || ext === 'oga') score += 5;
    else if (ext === 'wav') score += 3;

    scored.push({ title: clean, url, score, source: isLinguaFrench ? 'Lingua Libre' : 'Wiktionnaire' });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored[0] || null;
}

const DEFAULT_SPEECH_MSG = {
  noVoice: '此设备暂无法语语音。可在系统语音设置中添加法语人声。',
  startTimeout: '发音未能开始，请重试或检查系统音频。',
  endTimeout: '发音未能完成，请重试。',
  playingTts: (label) => `正在播放 · ${label}`,
  errorRetry: '发音失败，请重试或检查系统语音设置。',
  errorBrowser: '发音失败，请检查浏览器的语音设置。',
  preparing: '正在准备法语发音…',
  playingNative: (src) => `正在播放 · 真人母语录音（${src}）`,
};

export function createFrenchSpeaker({ getMessages } = {}) {
  const msg = () => getMessages?.()?.speech || DEFAULT_SPEECH_MSG;
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if (synth) {
    synth.getVoices();
    synth.addEventListener?.('voiceschanged', () => synth.getVoices());
  }

  const probe = typeof Audio === 'function' ? new Audio() : null;
  const codecSupport = {
    ogg: Boolean(probe?.canPlayType('audio/ogg; codecs="vorbis"')),
    wav: Boolean(probe?.canPlayType('audio/wav')),
    mp3: Boolean(probe?.canPlayType('audio/mpeg')),
  };

  const nativeCache = new Map();
  let active = null;
  let seq = 0;

  function stop() {
    seq += 1;
    if (!active) return;
    const current = active;
    active = null;
    clearTimeout(current.timer);
    current.abort?.abort();
    if (current.audio) {
      current.audio.onended = null;
      current.audio.onerror = null;
      current.audio.pause();
      current.audio.src = '';
    }
    if (current.utterance && synth) synth.cancel();
    current.button?.removeAttribute('aria-busy');
    if (current.feedback && current.clearMessage) current.feedback.textContent = '';
  }

  async function fetchNativeAudio(word, signal) {
    const key = word.toLocaleLowerCase('fr');
    if (nativeCache.has(key)) return nativeCache.get(key);
    const apiUrl = `https://fr.wiktionary.org/w/api.php?action=query&titles=${encodeURIComponent(key)}&generator=images&gimlimit=30&prop=imageinfo&iiprop=url&format=json&origin=*`;
    const res = await fetch(apiUrl, { signal, mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error('wikt-http');
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const entries = pages.map((p) => ({
      title: p?.title || '',
      url: p?.imageinfo?.[0]?.url || '',
    }));
    const best = pickBestNativeAudio(entries, codecSupport);
    nativeCache.set(key, best);
    return best;
  }

  function speakWithTTS(text, button, feedback, runId) {
    if (runId !== seq) return;
    const voice = pickBestFrenchVoice(synth?.getVoices() || []);
    if (!voice || typeof SpeechSynthesisUtterance !== 'function') {
      button?.removeAttribute('aria-busy');
      if (feedback) feedback.textContent = msg().noVoice;
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = text.includes(' ') ? 0.96 : 0.92;
    const label = voice.name.replace(/\s*\([^)]*\)\s*/g, ' ').trim() || voice.name;

    const finish = (message) => {
      if (runId !== seq) return;
      seq += 1;
      clearTimeout(active?.timer);
      active = null;
      button?.removeAttribute('aria-busy');
      if (feedback) feedback.textContent = message;
    };

    active = {
      utterance,
      button,
      feedback,
      clearMessage: true,
      timer: setTimeout(() => {
        finish(msg().startTimeout);
        synth.cancel();
      }, 6000),
    };

    utterance.onstart = () => {
      if (runId !== seq || !active) return;
      clearTimeout(active.timer);
      active.timer = setTimeout(() => {
        finish(msg().endTimeout);
        synth.cancel();
      }, 18000);
      if (feedback) feedback.textContent = msg().playingTts(label);
    };
    utterance.onend = () => finish('');
    utterance.onerror = () => finish(msg().errorRetry);
    try {
      synth.cancel();
      synth.speak(utterance);
    } catch (_) {
      finish(msg().errorBrowser);
    }
  }

  function playNativeUrl(url, source, button, feedback, runId) {
    return new Promise((resolve) => {
      const audio = new Audio(url);
      audio.preload = 'auto';
      const guard = setTimeout(() => {
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        if (runId === seq) {
          seq += 1;
          resolve('timeout');
        } else {
          resolve(false);
        }
      }, 6000);
      active = { audio, button, feedback, timer: guard, clearMessage: true };
      audio.onplaying = () => {
        if (runId !== seq) return;
        if (feedback) feedback.textContent = msg().playingNative(source);
      };
      audio.onended = () => {
        clearTimeout(guard);
        if (runId === seq) {
          active = null;
          button?.removeAttribute('aria-busy');
          if (feedback) feedback.textContent = '';
        }
        resolve(true);
      };
      audio.onerror = () => {
        clearTimeout(guard);
        resolve(false);
      };
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          clearTimeout(guard);
          resolve(false);
        });
      }
    });
  }

  function prefetch(rawText) {
    const text = String(rawText || '').trim();
    if (!text || typeof Audio !== 'function' || typeof fetch !== 'function' || !SINGLE_WORD_RE.test(text)) return;
    const key = text.toLocaleLowerCase('fr');
    if (nativeCache.has(key)) return;
    fetchNativeAudio(text, undefined).catch(() => {});
  }

  async function speak(rawText, button, feedback) {
    const text = String(rawText || '').trim();
    if (!text) return;
    stop();
    let runId = seq;
    button?.setAttribute('aria-busy', 'true');
    if (feedback) feedback.textContent = msg().preparing;

    const canTryNative = typeof Audio === 'function'
      && typeof fetch === 'function'
      && SINGLE_WORD_RE.test(text);

    if (canTryNative) {
      const key = text.toLocaleLowerCase('fr');
      // Fast synchronous path: if prefetched, invoke audio.play() inside the
      // user gesture tick so iOS Safari never drops activation.
      if (nativeCache.has(key)) {
        const cached = nativeCache.get(key);
        if (cached?.url) {
          const played = await playNativeUrl(cached.url, cached.source, button, feedback, runId);
          if (played === true) return;
          if (played === 'timeout') runId = seq;
          else if (runId !== seq) return;
        }
      } else {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1800);
        active = { abort: controller, button, feedback, timer: timeout, clearMessage: true };
        try {
          const native = await fetchNativeAudio(text, controller.signal);
          clearTimeout(timeout);
          if (runId !== seq) return;
          if (native?.url) {
            const played = await playNativeUrl(native.url, native.source, button, feedback, runId);
            if (played === true) return;
            if (played === 'timeout') runId = seq;
            else if (runId !== seq) return;
          }
        } catch (_) {
          clearTimeout(timeout);
          if (runId !== seq) return;
        }
      }
    }

    speakWithTTS(text, button, feedback, runId);
  }

  return { speak, stop, prefetch };
}
