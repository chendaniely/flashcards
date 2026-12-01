// What the Library says when GitHub can't be read: a sentence for a person, never a stack.
import { NotFoundError, RateLimitError } from '../../github';

export function errorMessage(error: unknown): string {
  if (error instanceof RateLimitError) {
    const time = error.resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}.`;
  }
  if (error instanceof NotFoundError) {
    return "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.";
  }
  if (error instanceof TypeError) return "Couldn't reach GitHub. Decks already on this device still work offline.";
  // RequestTimeoutError, FileTooLargeError and the rest already say what happened in a sentence.
  if (error instanceof Error) return error.message;
  return 'Something went wrong reading GitHub.';
}
