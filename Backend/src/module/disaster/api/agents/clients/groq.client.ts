import { ChatGroq } from '@langchain/groq';
import { z } from 'zod';
import { SEARCH_MODEL, VERIFY_MODEL } from '../../constants/disaster.constants';

const STRUCTURED_OUTPUT_METHODS = [
  'jsonSchema',
  'functionCalling',
  'jsonMode',
] as const;

function getApiKey(): string {
  const apiKey = process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    throw new Error('GROQ_API_KEY environment variable is not set');
  }

  return apiKey;
}

function createLlm(model: string): ChatGroq {
  return new ChatGroq({
    apiKey: getApiKey(),
    model,
    temperature: 0,
    maxRetries: 3,
  });
}

export function getSearchLlm(): ChatGroq {
  return createLlm(SEARCH_MODEL);
}

export function getVerifyLlm(): ChatGroq {
  return createLlm(VERIFY_MODEL);
}

export async function structuredInvoke<T>(
  model: string,
  schema: z.ZodType<T>,
  prompt: string,
): Promise<T> {
  const llm = createLlm(model);
  let lastError: unknown;

  for (const method of STRUCTURED_OUTPUT_METHODS) {
    try {
      let effectivePrompt = prompt;

      if (method === 'jsonMode') {
        effectivePrompt += `\n\nRespond with a single JSON object only, matching this JSON schema:\n${JSON.stringify(z.toJSONSchema(schema))}`;
      }

      const runnable = llm.withStructuredOutput(schema, { method });
      const result = await runnable.invoke(effectivePrompt);

      if (result !== null && result !== undefined) {
        return result as T;
      }
    } catch (error) {
      lastError = error;
    }
  }

  const message =
    lastError instanceof Error ? lastError.message : String(lastError);

  throw new Error(`structured output failed for ${model}: ${message}`);
}
