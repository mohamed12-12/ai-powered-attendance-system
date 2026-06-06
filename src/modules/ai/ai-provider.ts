import OpenAI from 'openai';
import { ServiceUnavailableError } from '../shared/errors';

export interface AiTextProvider {
  generateText(prompt: string): Promise<string>;
}

export interface OpenAiTextProviderOptions {
  apiKey: string;
  model: string;
}

export class OpenAiTextProvider implements AiTextProvider {
  private readonly client: OpenAI;

  constructor(private readonly options: OpenAiTextProviderOptions) {
    this.client = new OpenAI({ apiKey: options.apiKey });
  }

  async generateText(prompt: string): Promise<string> {
    const response = await this.client.responses.create({
      model: this.options.model,
      input: prompt,
    });

    const text = response.output_text?.trim();
    if (!text) {
      throw new ServiceUnavailableError('AI explanation service returned an empty response.');
    }

    return text;
  }
}
