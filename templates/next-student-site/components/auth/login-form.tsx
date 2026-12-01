'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { PhoneInput } from 'react-international-phone';
import 'react-international-phone/style.css';
import { toast } from 'sonner';
import { isCourse37Error } from '@course37/sdk';
import { LoginScreen, type LoginInputMode, type LoginSectionData } from '@course37/sections/login-section';
import { Button } from '@course37/sections/ui/button';
import { clearResources, useCourse37 } from '@/components/course37-provider';
import { Input } from '@/components/ui/input';
import { isFullPhone, normalizePhone } from '@/lib/phone';

/**
 * Sign in, sign up and reset a password through the Course37 public API.
 * Same steps, fields and wording as the Course37 student site. The text is
 * English; change it here or plug in your own translations.
 */

type Step =
  | 'identifier'
  | 'existing-user'
  | 'new-user-otp'
  | 'new-user-password'
  | 'forgot-password-input'
  | 'forgot-password-otp'
  | 'forgot-password-new-password';

const OTP_LENGTH = 6;

const T = {
  invalidPhone: 'Please enter a valid phone number',
  identifierRequired: 'Email or phone number is required',
  passwordMin: 'Password must be at least 6 characters',
  passwordsDontMatch: "Passwords don't match",
  otpLength: `OTP must be ${OTP_LENGTH} digits`,
  wrongLogin: 'Your login information is incorrect. Please try again.',
  somethingWrong: 'Something went wrong',
};

/** Only same-site paths, so ?next= cannot send students to another website. */
function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard';
}

function messageOf(error: unknown, fallback = T.somethingWrong): string {
  if (!isCourse37Error(error)) return fallback;
  switch (error.code) {
    case 'invalid_credentials':
      return T.wrongLogin;
    case 'device_limit_reached':
      return "You've reached the maximum number of devices allowed for your account. Sign out on another device, or reset your password to sign out of all devices.";
    case 'rate_limited':
      return 'Too many attempts. Please try again in a few minutes.';
    case 'headless_mode_required':
      return 'Student sign-in is not switched on for this website yet (Course37 admin → Integrations → Developer API → Headless).';
    case 'network_error':
    case 'timeout':
      return 'Could not reach the server. Check your connection and try again.';
    default:
      return error.message || fallback;
  }
}

export function LoginForm({
  design,
  organization,
}: {
  design: Partial<LoginSectionData>;
  organization: { name: string; logo: string | null } | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const { client } = useCourse37();
  const next = safeNext(params.get('next') ?? params.get('callbackUrl'));

  const [signupMode, setSignupMode] = useState(params.get('mode') === 'signup');
  const [step, setStep] = useState<Step>('identifier');
  const [inputMode, setInputMode] = useState<LoginInputMode>('phone');
  /** What is typed on the first screen. */
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  /** The account being signed in / reset (phone numbers in +880 form). */
  const [identifier, setIdentifier] = useState('');
  /** The reset form was opened from the password step (Back returns there). */
  const [fromPassword, setFromPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  const kind = inputMode === 'email' ? 'email' : 'phone';
  const kindLabel = inputMode === 'email' ? 'Email' : 'Phone';

  const go = (to: Step) => {
    setErrors({});
    setShowPassword(false);
    setStep(to);
  };

  const finishSignIn = () => {
    clearResources();
    router.replace(next);
    router.refresh();
  };

  /** Validate a typed email/phone; returns it normalized, or null after showing why not. */
  const checkIdentifier = (value: string, show: (message: string) => void): string | null => {
    if (inputMode === 'phone') {
      if (!isFullPhone(value)) {
        show(T.invalidPhone);
        return null;
      }
      return normalizePhone(value);
    }
    if (!value.trim()) {
      show(T.identifierRequired);
      return null;
    }
    return value.trim();
  };

  // ---- first screen -----------------------------------------------------------

  const onIdentifierSubmit = async () => {
    const target = checkIdentifier(typed, setTypedError);
    if (!target) return;
    setTypedError(null);
    setIdentifier(target);
    if (signupMode) {
      await sendSignupOtp(target);
    } else {
      setPassword('');
      go('existing-user');
    }
  };

  // ---- sign in ---------------------------------------------------------------------

  const onPasswordSubmit = async () => {
    if (!password) {
      setErrors({ password: 'Password is required' });
      return;
    }
    let navigating = false;
    setIsLoading(true);
    try {
      await client.auth.signIn({ identifier, password });
      toast.success('Login successful', { duration: 1500 });
      navigating = true;
      finishSignIn();
    } catch (error) {
      toast.error(messageOf(error), { duration: isCourse37Error(error) && error.code === 'device_limit_reached' ? 8000 : 4000 });
    } finally {
      if (!navigating) setIsLoading(false);
    }
  };

  // ---- sign up -----------------------------------------------------------------------

  const sendSignupOtp = async (target: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      await client.auth.sendSignupOtp(target);
      toast.success(`OTP sent to your ${kind}`, { duration: 3000 });
      setOtp('');
      go('new-user-otp');
      return true;
    } catch (error) {
      toast.error(messageOf(error, 'Failed to send OTP'), { duration: 5000 });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const onOtpSubmit = () => {
    if (otp.length !== OTP_LENGTH) {
      setErrors({ otp: T.otpLength });
      return;
    }
    // The code is checked when the account is created (next step).
    setName('');
    setPassword('');
    setConfirm('');
    go('new-user-password');
  };

  const onNewPasswordSubmit = async () => {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = 'Name is required';
    if (password.length < 6) found.password = T.passwordMin;
    if (confirm !== password) found.confirm = T.passwordsDontMatch;
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    let navigating = false;
    setIsLoading(true);
    try {
      await client.auth.signUp({ identifier, otp, password, name: name.trim() });
      toast.success('Account created successfully!', { duration: 1500 });
      navigating = true;
      finishSignIn();
    } catch (error) {
      toast.error(messageOf(error, 'Failed to create account'), { duration: 4000 });
      // A wrong or expired code is fixed on the code step.
      if (isCourse37Error(error) && (error.code === 'invalid_otp' || error.code === 'otp_expired')) go('new-user-otp');
    } finally {
      if (!navigating) setIsLoading(false);
    }
  };

  // ---- forgot password -------------------------------------------------------------------

  /** From the first screen: carry whatever was typed (a bare "+880" stays as is). */
  const onForgotPasswordFromIdentifier = () => {
    const value = typed.trim();
    setIdentifier(inputMode === 'phone' && isFullPhone(value) ? normalizePhone(value) : value);
    setTypedError(null);
    setFromPassword(false);
    go('forgot-password-input');
  };

  const onForgotPasswordFromPassword = () => {
    setFromPassword(true);
    go('forgot-password-input');
  };

  const goBackFromForgotPassword = () => {
    if (fromPassword) {
      go('existing-user');
    } else {
      setTyped(identifier);
      go('identifier');
    }
  };

  const onForgotPasswordSubmit = async () => {
    const target = checkIdentifier(identifier, (message) => toast.error(message, { duration: 3000 }));
    if (!target) return;
    if (target !== identifier) setIdentifier(target);
    setIsLoading(true);
    try {
      await client.auth.forgotPassword(target);
      toast.success(`OTP sent to your ${kind}`, { duration: 3000 });
      setOtp('');
      go('forgot-password-otp');
    } catch (error) {
      toast.error(messageOf(error, 'Failed to send password reset OTP. Please try again.'), { duration: 5000 });
    } finally {
      setIsLoading(false);
    }
  };

  const onForgotPasswordOtpSubmit = async () => {
    if (otp.length !== OTP_LENGTH) {
      setErrors({ otp: T.otpLength });
      return;
    }
    setIsLoading(true);
    try {
      const { resetToken: token } = await client.auth.verifyResetOtp({ identifier, otp });
      setResetToken(token);
      setPassword('');
      setConfirm('');
      toast.success('OTP verified successfully!', { duration: 2000 });
      go('forgot-password-new-password');
    } catch (error) {
      toast.error(messageOf(error, 'Invalid or expired OTP'), { duration: 3000 });
    } finally {
      setIsLoading(false);
    }
  };

  const onResetPasswordSubmit = async () => {
    const found: Record<string, string> = {};
    if (password.length < 6) found.password = T.passwordMin;
    if (confirm !== password) found.confirm = T.passwordsDontMatch;
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setIsLoading(true);
    try {
      await client.auth.resetPassword({ resetToken, password });
    } catch (error) {
      toast.error(messageOf(error, 'Reset link expired. Please request a new OTP.'), { duration: 5000 });
      setIsLoading(false);
      return;
    }
    toast.success('Password reset successfully! Signing you in...', { duration: 3000 });
    try {
      // Resetting signs out every device: sign in again with the new password.
      await client.auth.signIn({ identifier, password });
      toast.success('Login successful!', { duration: 1500 });
      finishSignIn();
    } catch {
      toast.error('Password reset successfully, but auto-login failed. Please log in manually.', { duration: 4000 });
      setTimeout(() => {
        setIsLoading(false);
        setPassword('');
        setTyped(identifier);
        go('identifier');
      }, 2000);
    }
  };

  // ---- pieces ------------------------------------------------------------------------------

  const fieldError = (key: string) => (errors[key] ? <p className="text-destructive text-sm">{errors[key]}</p> : null);

  const backButton = (onClick: () => void) => (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className="mb-3 -ml-2">
      <ArrowLeft className="w-4 h-4 mr-2" />
      Back
    </Button>
  );

  const submitButton = (label: string, busyLabel: string, disabled = false) => (
    <Button type="submit" className="w-full h-12 text-base font-medium" disabled={isLoading || disabled}>
      {isLoading ? (
        <>
          <Loader2 className="w-5 h-5 mr-2 animate-spin" />
          {busyLabel}
        </>
      ) : (
        label
      )}
    </Button>
  );

  const passwordField = (label: string, value: string, onChange: (v: string) => void, placeholder: string, autoComplete: string, key: string, withToggle = true) => (
    <div className="grid gap-2">
      <label className="text-base font-medium">{label}</label>
      <div className="relative">
        <Input
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={isLoading}
          aria-invalid={!!errors[key]}
          className={`h-12 text-base ${withToggle ? 'pr-12' : ''}`}
        />
        {withToggle && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        )}
      </div>
      {fieldError(key)}
    </div>
  );

  const otpField = (
    <div className="grid gap-2">
      <label className="text-base font-medium">Enter {OTP_LENGTH}-Digit Code</label>
      <Input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        maxLength={OTP_LENGTH}
        value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
        className="text-center text-2xl sm:text-3xl tracking-[0.5em] h-14 font-mono"
        disabled={isLoading}
        aria-invalid={!!errors.otp}
        autoFocus
      />
      {fieldError('otp')}
    </div>
  );

  /** The +880 country box, the same as the Course37 student site. */
  const phoneField = (value: string, onChange: (v: string) => void) => (
    <div className="w-full phone-input-login">
      <PhoneInput
        value={value}
        onChange={onChange}
        defaultCountry="bd"
        disabled={isLoading}
        placeholder="Enter your mobile number"
        inputClassName="w-full h-12"
        className="w-full"
      />
    </div>
  );

  const submit = (handler: () => void | Promise<unknown>) => (e: React.FormEvent) => {
    e.preventDefault();
    void handler();
  };

  const otpSubtitle = `We sent a ${OTP_LENGTH}-digit code to your ${kind}`;
  const headings: Partial<Record<Step, { title: string; subtitle: string }>> = {
    'existing-user': { title: 'Enter Your Password', subtitle: 'Enter your password to continue' },
    'new-user-otp': { title: 'Verify Your Account', subtitle: otpSubtitle },
    'new-user-password': { title: 'Set Your Password', subtitle: 'Create a password for your account (minimum 6 characters)' },
    'forgot-password-input': { title: 'Forgot Password?', subtitle: 'We will send you a code to reset your password' },
    'forgot-password-otp': { title: 'Verify OTP', subtitle: otpSubtitle },
    'forgot-password-new-password': { title: 'Set New Password', subtitle: 'Create a new password for your account' },
  };

  const stepContent = (
    <>
      {step === 'existing-user' && (
        <div>
          <div className="mb-5">
            {backButton(() => {
              setTyped(identifier);
              go('identifier');
            })}
            <p className="text-base text-muted-foreground">
              Signing in as <span className="font-semibold text-foreground">{identifier}</span>
            </p>
          </div>
          <form onSubmit={submit(onPasswordSubmit)} className="space-y-5">
            {passwordField('Password', password, setPassword, 'Enter your password', 'current-password', 'password')}
            <Button type="button" variant="link" className="px-0 text-base h-auto" onClick={onForgotPasswordFromPassword} disabled={isLoading}>
              Forgot Password?
            </Button>
            {submitButton('Sign In', 'Signing in...')}
            <p className="text-center text-sm text-muted-foreground">
              New here?{' '}
              <button type="button" className="font-medium text-primary hover:underline" disabled={isLoading} onClick={() => void sendSignupOtp(identifier)}>
                Create an account
              </button>
            </p>
          </form>
        </div>
      )}

      {step === 'new-user-otp' && (
        <div>
          <div className="mb-5">
            {backButton(() => {
              setTyped(identifier);
              go('identifier');
            })}
            <p className="text-base text-muted-foreground">
              Code sent to <span className="font-semibold text-foreground">{identifier}</span>
            </p>
          </div>
          <form onSubmit={submit(onOtpSubmit)} className="space-y-5">
            {otpField}
            <Button type="button" variant="link" className="px-0 text-base h-auto" onClick={() => void sendSignupOtp(identifier)} disabled={isLoading}>
              Resend code
            </Button>
            {submitButton('Verify & Continue', 'Verifying...')}
          </form>
        </div>
      )}

      {step === 'new-user-password' && (
        <form onSubmit={submit(onNewPasswordSubmit)} className="space-y-5">
          <div className="grid gap-2">
            <label className="text-base font-medium">Your Name</label>
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              autoComplete="name"
              disabled={isLoading}
              aria-invalid={!!errors.name}
              className="h-12 text-base"
              autoFocus
            />
            {fieldError('name')}
          </div>
          {passwordField('Password', password, setPassword, 'At least 6 characters', 'new-password', 'password')}
          {passwordField('Confirm Password', confirm, setConfirm, 'Re-enter your password', 'new-password', 'confirm', false)}
          {submitButton('Create Account', 'Creating account...')}
        </form>
      )}

      {step === 'forgot-password-input' && (
        <div>
          <div className="mb-5">
            {backButton(goBackFromForgotPassword)}
            <p className="text-base text-muted-foreground">Enter your {kind} to receive a password reset code</p>
          </div>
          <form onSubmit={submit(onForgotPasswordSubmit)} className="space-y-5">
            <div>
              <label className="text-base font-medium">{kindLabel}</label>
              <div className="mt-2">
                {inputMode === 'email' ? (
                  <Input
                    type="email"
                    autoComplete="email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter your email address"
                    disabled={isLoading}
                    className="h-12 text-base"
                  />
                ) : (
                  phoneField(identifier, setIdentifier)
                )}
              </div>
            </div>
            {submitButton('Send Reset Code', 'Sending OTP...', !identifier)}
          </form>
        </div>
      )}

      {step === 'forgot-password-otp' && (
        <div>
          <div className="mb-5">
            {backButton(() => go('forgot-password-input'))}
            <p className="text-base text-muted-foreground">
              Code sent to <span className="font-semibold text-foreground">{identifier}</span>
            </p>
          </div>
          <form onSubmit={submit(onForgotPasswordOtpSubmit)} className="space-y-5">
            {otpField}
            <Button type="button" variant="link" className="px-0 text-base h-auto" onClick={() => void onForgotPasswordSubmit()} disabled={isLoading}>
              Resend code
            </Button>
            {submitButton('Verify OTP', 'Verifying...')}
          </form>
        </div>
      )}

      {step === 'forgot-password-new-password' && (
        <form onSubmit={submit(onResetPasswordSubmit)} className="space-y-5">
          {passwordField('New Password', password, setPassword, 'At least 6 characters', 'new-password', 'password')}
          {passwordField('Confirm Password', confirm, setConfirm, 'Re-enter your password', 'new-password', 'confirm', false)}
          {submitButton('Reset Password & Sign In', 'Resetting password...')}
        </form>
      )}
    </>
  );

  return (
    <div className="py-6 sm:py-10">
      <LoginScreen
        // Google sign-in is not part of the public API yet.
        data={{ ...design, googlePosition: 'hidden' }}
        organization={organization}
        labels={
          signupMode
            ? { headline: 'Create Your Account', subtitle: 'Sign up with your mobile number or email to start learning', continue: 'Send Code', checking: 'Sending OTP...' }
            : { forgotPassword: 'Forgot Password?' }
        }
        step={step === 'identifier' ? undefined : { key: step, ...headings[step]!, content: stepContent }}
        inputMode={inputMode}
        onInputModeChange={(mode) => {
          setInputMode(mode);
          setTypedError(null);
          if (mode === 'email') setTyped('');
        }}
        identifierField={
          <div className="grid gap-2">
            {inputMode === 'email' ? (
              <Input
                type="email"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Enter your email address"
                autoComplete="email"
                disabled={isLoading}
                aria-invalid={!!typedError}
                className="w-full h-12 text-base"
              />
            ) : (
              phoneField(typed, setTyped)
            )}
            {typedError && <p className="text-destructive text-sm">{typedError}</p>}
          </div>
        }
        captcha={null}
        onSubmit={submit(onIdentifierSubmit)}
        onForgotPassword={onForgotPasswordFromIdentifier}
        isLoading={isLoading}
      />
      {step === 'identifier' && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {signupMode ? 'Already have an account? ' : 'New here? '}
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => {
              setSignupMode(!signupMode);
              setTypedError(null);
            }}
          >
            {signupMode ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      )}
    </div>
  );
}
