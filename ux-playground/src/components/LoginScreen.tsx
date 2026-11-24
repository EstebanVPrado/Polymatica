import { FormEvent, ReactNode, useState } from 'react';
import daedalusFresco from '../assets/daedalus-roman-fresco.jpg';

const MIN_PASSWORD_LENGTH = 8;

const TEST_USER = {
  email: 'test@daedalus.app',
  password: 'password',
};

type AuthMode = 'signin' | 'signup';

const inputClassName =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50';

const submitClassName =
  'inline-flex h-8 w-full shrink-0 items-center justify-center rounded-lg border border-transparent bg-action px-2.5 text-sm font-medium whitespace-nowrap text-action-foreground transition-all outline-none select-none hover:bg-action/80 focus-visible:border-action/40 focus-visible:ring-3 focus-visible:ring-action/30 active:translate-y-px disabled:pointer-events-none disabled:opacity-50';

const devSignInClassName =
  'inline-flex h-8 w-full shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-background px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all outline-none select-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px disabled:pointer-events-none disabled:opacity-50';

export function LoginScreen({
  onAuthenticated,
}: {
  onAuthenticated: (email: string) => void;
}) {
  const [mode, setMode] = useState<AuthMode>('signin');

  return (
    <div className="auth-screen flex h-svh overflow-hidden bg-background text-foreground antialiased">
      <div className="app-drag-region absolute inset-x-0 top-0 z-30 h-10" />

      <aside className="app-drag-region relative hidden min-h-0 w-[60%] shrink-0 lg:block">
        <img
          src={daedalusFresco}
          alt="Daedalus fashioning wings in his workshop, in the manner of a Roman fresco"
          className="absolute inset-0 h-full w-full origin-center scale-110 object-cover object-[center_42%] brightness-[0.6]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-background/25" />

        <div className="absolute top-12 right-12 left-20 z-10 max-w-xl text-white xl:top-14">
          <p className="text-5xl font-semibold tracking-[-0.03em] text-balance drop-shadow-sm xl:text-6xl">
            Polymatica AI
          </p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85 xl:text-base">
            Local-first workspace for notes, research, and AI
          </p>
        </div>

        <p className="absolute right-12 bottom-6 left-20 text-xs text-white/65">
          Daedalus fashioning the wings — Roman fresco
        </p>
      </aside>

      <div className="app-drag-region flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="pt-12 pr-6 pl-20 sm:pr-8 lg:hidden">
          <p className="text-3xl font-semibold tracking-[-0.03em]">Polymatica AI</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Local-first workspace for notes, research, and AI
          </p>
        </div>
        <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          {mode === 'signin' ? (
            <SignInCard
              onAuthenticated={onAuthenticated}
              onCreateAccount={() => setMode('signup')}
            />
          ) : (
            <SignUpCard
              onAuthenticated={onAuthenticated}
              onSignIn={() => setMode('signin')}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="app-no-drag w-full max-w-sm">
      <div className="mb-6 space-y-1.5">
        <h1 className="text-xl font-normal tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
      <div className="mt-6 text-sm text-muted-foreground">{footer}</div>
    </div>
  );
}

function AuthField({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-center gap-2 text-sm leading-none font-medium select-none">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {message}
    </p>
  );
}

function AuthTextButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="font-medium text-foreground underline-offset-4 hover:underline"
    >
      {children}
    </button>
  );
}

function SignInCard({
  onAuthenticated,
  onCreateAccount,
}: {
  onAuthenticated: (email: string) => void;
  onCreateAccount: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    onAuthenticated(email.trim());
  }

  function signInAsTestUser() {
    setError(null);
    setEmail(TEST_USER.email);
    setPassword(TEST_USER.password);
    setPending(true);
    onAuthenticated(TEST_USER.email);
  }

  return (
    <AuthCard
      title="Sign in"
      description="Access your Polymatica AI workspace."
      footer={
        <>
          No account yet? <AuthTextButton onClick={onCreateAccount}>Create one</AuthTextButton>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <AuthError message={error} />
        <AuthField id="email" label="Email">
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClassName}
          />
        </AuthField>
        <AuthField
          id="password"
          label="Password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters for new accounts.`}
        >
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClassName}
          />
        </AuthField>
        <button type="submit" className={submitClassName} disabled={pending}>
          {pending ? 'Please wait…' : 'Sign in'}
        </button>
        {import.meta.env.DEV ? (
          <button type="button" className={devSignInClassName} onClick={signInAsTestUser} disabled={pending}>
            Dev: sign in as test user
          </button>
        ) : null}
      </form>
    </AuthCard>
  );
}

function SignUpCard({
  onAuthenticated,
  onSignIn,
}: {
  onAuthenticated: (email: string) => void;
  onSignIn: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setPending(true);
    onAuthenticated(email.trim());
  }

  return (
    <AuthCard
      title="Create account"
      description="Choose an email and password for this workspace."
      footer={
        <>
          Already have an account? <AuthTextButton onClick={onSignIn}>Sign in</AuthTextButton>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <AuthError message={error} />
        <AuthField id="name" label="Name">
          <input
            id="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClassName}
          />
        </AuthField>
        <AuthField id="signup-email" label="Email">
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClassName}
          />
        </AuthField>
        <AuthField id="signup-password" label="Password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClassName}
          />
        </AuthField>
        <AuthField id="confirm" label="Confirm password">
          <input
            id="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className={inputClassName}
          />
        </AuthField>
        <button type="submit" className={submitClassName} disabled={pending}>
          {pending ? 'Please wait…' : 'Continue'}
        </button>
      </form>
    </AuthCard>
  );
}
