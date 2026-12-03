import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TextAnalysis {
  category: string;
  categoryConfidence: number;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  priorityConfidence: number;
  resolutionHours: number;
  model?: string;
  keywords?: string[];
}

interface DuplicateCandidate {
  id: string;
  text: string;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private baseUrl: string;
  private token: string;

  constructor(private config: ConfigService) {
    this.baseUrl = (config.get('AI_SERVICE_URL') || 'http://localhost:8001').replace(/\/$/, '');
    this.token = config.get('AI_SERVICE_TOKEN') || 'smart-civic-ai-dev-token';
  }

  private async request<T>(path: string, body: unknown, timeout = 20_000): Promise<T | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AI-Token': this.token,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`AI service ${res.status}`);
      return (await res.json()) as T;
    } catch (error) {
      this.logger.warn(`AI service unavailable (${path}): ${(error as Error).message}`);
      return null;
    }
  }

  async analyzeText(input: { title: string; description: string; language?: string }): Promise<TextAnalysis> {
    const remote = await this.request<TextAnalysis>('/analyze', input);
    if (remote?.category && remote?.priority) {
      return { ...remote, model: remote.model || 'smart-civic-ai' };
    }
    return this.fallbackAnalyze(`${input.title} ${input.description}`);
  }

  private fallbackAnalyze(text: string): TextAnalysis {
    const lower = text.toLowerCase();
    const rules: Array<{
      code: string;
      words: string[];
      baseHours: number;
      priority?: TextAnalysis['priority'];
    }> = [
      { code: 'road-damage', words: ['pothole', 'road', 'pavement', 'asphalt', 'street damage', 'குழி', 'சாலை', 'சேதம்'], baseHours: 48 },
      { code: 'water-leakage', words: ['water', 'leak', 'pipe', 'tap', 'supply', 'தண்ணீர்', 'குழாய்', 'கசிவு'], baseHours: 24 },
      { code: 'garbage', words: ['garbage', 'trash', 'waste', 'litter', 'bin', 'குப்பை', 'கழிவு'], baseHours: 24 },
      { code: 'streetlight', words: ['streetlight', 'street light', 'lamp', 'light', 'dark', 'மின்', 'விளக்கு', 'இருள்'], baseHours: 12 },
      { code: 'drainage', words: ['drain', 'sewage', 'blockage', 'overflow', 'stagnant', 'வடிகால்', 'சாக்கடை', 'தேங்கிய'], baseHours: 36 },
      { code: 'park-maintenance', words: ['park', 'tree', 'garden', 'playground', 'பூங்கா', 'மரம்'], baseHours: 72 },
      { code: 'public-safety', words: ['accident', 'injury', 'unsafe', 'collapse', 'fire', 'live wire', 'விபத்து', 'ஆபத்து', 'தீ'], baseHours: 8 },
    ];

    let best = { code: 'other', hits: 0, baseHours: 72 };
    for (const rule of rules) {
      const hits = rule.words.filter((w) => lower.includes(w)).length;
      if (hits > best.hits) best = { code: rule.code, hits, baseHours: rule.baseHours };
    }

    const critical = ['live wire', 'fire', 'collapse', 'injury', 'accident', 'flood', 'ஆபத்து', 'விபத்து', 'தீ'];
    const high = ['overflow', 'blocked', 'leak', 'unsafe', 'dark', 'broken', 'sewage', 'தேங்கிய', 'உடைந்த'];
    let priority: TextAnalysis['priority'] = 'MEDIUM';
    if (critical.some((w) => lower.includes(w))) priority = 'CRITICAL';
    else if (high.some((w) => lower.includes(w))) priority = 'HIGH';
    else if (lower.length < 40 && best.hits === 0) priority = 'LOW';

    return {
      category: best.code,
      categoryConfidence: best.hits ? Math.min(0.92, 0.55 + best.hits * 0.1) : 0.35,
      priority,
      priorityConfidence: critical.some((w) => lower.includes(w)) ? 0.9 : 0.62,
      resolutionHours: best.baseHours,
      model: 'smart-civic-heuristic',
    };
  }

  async detectDuplicates(text: string, candidates: DuplicateCandidate[]) {
    if (!candidates.length) return { duplicates: [] as Array<{ id: string; score: number }>, isDuplicate: false };
    const remote = await this.request<{ duplicates: Array<{ id: string; score: number }>; isDuplicate: boolean }>(
      '/detect-duplicate',
      { text, candidates },
    );
    if (remote?.duplicates) return remote;

    // Local Jaccard fallback keeps duplicate detection useful offline.
    const tokens = new Set(this.tokens(text));
    const duplicates = candidates
      .map((c) => {
        const other = new Set(this.tokens(c.text));
        const intersection = [...tokens].filter((t) => other.has(t)).length;
        const union = new Set([...tokens, ...other]).size || 1;
        return { id: c.id, score: Number((intersection / union).toFixed(3)) };
      })
      .filter((d) => d.score >= 0.25)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    return { duplicates, isDuplicate: duplicates.some((d) => d.score >= 0.72) };
  }

  private tokens(text: string) {
    return text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2);
  }

  async chat(message: string, language: string, history: Array<{ role: string; content: string }> = []) {
    const remote = await this.request<{ reply: string; model?: string }>('/chat', {
      message,
      language,
      history,
    });
    if (remote?.reply) return remote;
    return { reply: this.fallbackChat(message, language), model: 'smart-civic-heuristic' };
  }

  private fallbackChat(message: string, language: string) {
    const lower = message.toLowerCase();
    const ta = language === 'ta';
    if (lower.includes('track') || lower.includes('status') || lower.includes('நிலை') || lower.includes('கண்காண')) {
      return ta
        ? 'உங்கள் புகாரின் SC-XXXXXXXX எண்ணைப் பயன்படுத்தி “புகாரை கண்காணிக்க” பக்கத்தில் நிலையைப் பார்க்கலாம். நீங்கள் உள்நுழைந்து “எனது புகார்கள்” பகுதியிலும் நேரடியாகப் பார்க்கலாம்.'
        : 'You can follow your complaint from **Track Complaint** using its SC-XXXXXXXX tracking ID, or sign in and open **My Complaints** to see the live timeline and officer notes.';
    }
    if (lower.includes('garbage') || lower.includes('குப்பை')) {
      return ta
        ? 'குப்பை தொடர்பான புகாரை “புதிய புகார்” பக்கத்தில் புகைப்படத்துடன் பதிவிடுங்கள். AI அதை துப்புரவுத் துறைக்கு பரிந்துரைக்கும். பொதுவாக 24 மணி நேரத்தில் தீர்க்கப்படும்.'
        : 'For garbage issues, create a report in **Report an Issue** and add a photo. The AI will suggest the Sanitation department; these complaints usually have a 24-hour target.';
    }
    if (lower.includes('emergency') || lower.includes('fire') || lower.includes('ஆபத்து')) {
      return ta
        ? 'உடனடி ஆபத்து இருந்தால் 112 அவசர சேவையை அழைக்கவும். பின்னர் SMART CIVIC-ல் முன்னுரிமை “Critical” எனத் தேர்ந்தெடுத்து புகாரைப் பதிவிடுங்கள்.'
        : 'If there is immediate danger, call **112** first. Then report it here with priority set to **Critical** so the department can respond urgently.';
    }
    return ta
      ? 'நான் SMART CIVIC உதவியாளர். புகார் பதிவிடுதல், புகாரைக் கண்காணித்தல், துறைகள், அவசர நடைமுறைகள் பற்றி கேளுங்கள். உங்கள் நகரின் சுத்தமான எதிர்காலத்திற்கு உதவியதற்கு நன்றி!'
      : 'I am the SMART CIVIC assistant. Ask me about reporting an issue, tracking a complaint, departments, or what happens after a field worker submits completion evidence. How can I help your community today?';
  }

  async classifyImage(buffer: Buffer, mimetype: string, filename: string, language = 'en') {
    try {
      const form = new FormData();
      const blob = new Blob([new Uint8Array(buffer)], { type: mimetype });
      form.append('image', blob, filename);
      form.append('language', language);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25_000);
      const res = await fetch(`${this.baseUrl}/classify-image`, {
        method: 'POST',
        headers: { 'X-AI-Token': this.token },
        body: form,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`AI service ${res.status}`);
      return (await res.json()) as {
        category: string;
        label: string;
        confidence: number;
        labels: Array<{ label: string; confidence: number }>;
        model: string;
      };
    } catch (error) {
      this.logger.warn(`Image classification unavailable: ${(error as Error).message}`);
      return {
        category: 'other',
        label: 'Civic issue',
        confidence: 0.3,
        labels: [],
        model: 'unavailable',
      };
    }
  }

  async transcribe(buffer: Buffer, mimetype: string, filename: string, language = 'en') {
    try {
      const form = new FormData();
      const blob = new Blob([new Uint8Array(buffer)], { type: mimetype });
      form.append('audio', blob, filename);
      form.append('language', language);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90_000);
      const res = await fetch(`${this.baseUrl}/transcribe`, {
        method: 'POST',
        headers: { 'X-AI-Token': this.token },
        body: form,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        const detail = await res.text();
        throw new Error(detail || `AI service ${res.status}`);
      }
      return (await res.json()) as {
        text: string;
        language: string;
        confidence?: number;
        provider: string;
      };
    } catch (error) {
      this.logger.warn(`Transcription unavailable: ${(error as Error).message}`);
      return null;
    }
  }

  async hotspots(points: Array<{ lat: number; lng: number; weight?: number }>) {
    const remote = await this.request<{ hotspots: Array<{ lat: number; lng: number; count: number; radiusKm?: number }> }>(
      '/hotspots',
      { points },
    );
    if (remote?.hotspots) return remote.hotspots;
    const buckets = new Map<string, { lat: number; lng: number; count: number }>();
    for (const p of points) {
      const key = `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`;
      const b = buckets.get(key);
      if (b) b.count += 1;
      else buckets.set(key, { lat: p.lat, lng: p.lng, count: 1 });
    }
    return [...buckets.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  }

  async narrative(stats: unknown, language = 'en') {
    const remote = await this.request<{ narrative: string }>('/narrative', { stats, language });
    if (remote?.narrative) return remote.narrative;
    const s = stats as Record<string, number>;
    if (language === 'ta') {
      return `இந்த காலகட்டத்தில் ${s.total ?? 0} புகார்கள் பதிவாகியுள்ளன; ${s.resolved ?? 0} தீர்க்கப்பட்டுள்ளன. சராசரி தீர்வு நேரம் ${s.avgResolutionHours ?? 0} மணி நேரம். தொடர்ந்து அதிக புகார்கள் வரும் பகுதிகளுக்கு கூடுதல் கவனம் தேவை.`;
    }
    return `During this period ${s.total ?? 0} complaints were recorded and ${s.resolved ?? 0} were resolved. The average resolution time is ${s.avgResolutionHours ?? 0} hours. ${s.overdue ? `${s.overdue} complaints are overdue and need escalation.` : 'No overdue complaints were detected.'} Prioritise repeat hotspots and overdue high-priority cases for the biggest service improvement.`;
  }
}
