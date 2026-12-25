import type {
  EngineClient,
  EngineEvalRequest,
  EngineEvaluation,
} from '../../features/analysis/types';

export interface FakeEngineCall {
  fen: string;
  depth: number;
}

export type FakeEngineHandler = (
  request: EngineEvalRequest,
) => EngineEvaluation | Promise<EngineEvaluation>;

export const NEUTRAL_EVALUATION: EngineEvaluation = {
  score: { type: 'cp', value: 0 },
  bestMove: null,
  pv: [],
  depth: 0,
};

export class FakeEngine implements EngineClient {
  readonly calls: FakeEngineCall[] = [];
  disposed = false;

  constructor(private readonly handler: FakeEngineHandler = () => NEUTRAL_EVALUATION) {}

  async evaluate(request: EngineEvalRequest): Promise<EngineEvaluation> {
    this.calls.push({ fen: request.fen, depth: request.depth });
    if (request.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    const result = await this.handler(request);
    return { ...result, depth: result.depth || request.depth };
  }

  dispose(): void {
    this.disposed = true;
  }
}
