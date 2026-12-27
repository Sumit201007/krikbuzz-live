'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Shield, UserPlus, LogIn } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const signupSchema = z
  .object({
    name: z.string().min(2, 'Full name must be at least 2 characters'),
    email: z.string().email('Enter a valid email'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const router = useRouter();
  const { login, signup } = useAuth();
  const { toast } = useToast();

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const signupForm = useForm<z.infer<typeof signupSchema>>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onLogin = async (values: z.infer<typeof loginSchema>) => {
    try {
      const user = await login(values.email, values.password);
      toast(`Welcome back, ${user.name}!`, `Signed in as ${user.role}`, 'success');
      router.push(user.role === 'ADMIN' ? '/admin' : '/');
    } catch (err) {
      toast('Sign in failed', (err as Error).message, 'error');
    }
  };

  const onSignup = async (values: z.infer<typeof signupSchema>) => {
    try {
      const user = await signup(values.name, values.email, values.password);
      toast('Account created!', `Welcome to Krikbuzz Live, ${user.name}`, 'success');
      router.push('/');
    } catch (err) {
      toast('Signup failed', (err as Error).message, 'error');
    }
  };

  return (
    <div className="max-w-md mx-auto py-6 space-y-6">
      <div className="card-surface p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="h-12 w-12 mx-auto rounded-xl bg-navy-900 text-white font-extrabold text-lg flex items-center justify-center">
            KB
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {mode === 'login' ? 'Sign in to Krikbuzz Live' : 'Create your Fan Account'}
          </h1>
          <p className="text-xs text-slate-500">Every Ball. Every Moment. Powered by AI.</p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-navy-800">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 rounded-md text-xs font-bold transition ${
              mode === 'login' ? 'bg-white dark:bg-navy-900 text-cricket-600 shadow-sm' : 'text-slate-500'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`py-2 rounded-md text-xs font-bold transition ${
              mode === 'signup' ? 'bg-white dark:bg-navy-900 text-cricket-600 shadow-sm' : 'text-slate-500'
            }`}
          >
            Sign Up
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input
                type="email"
                {...loginForm.register('email')}
                className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                placeholder="you@example.com"
              />
              {loginForm.formState.errors.email && (
                <p className="text-[11px] text-red-500 mt-1">{loginForm.formState.errors.email.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Password</label>
              <input
                type="password"
                {...loginForm.register('password')}
                className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                placeholder="••••••••"
              />
              {loginForm.formState.errors.password && (
                <p className="text-[11px] text-red-500 mt-1">{loginForm.formState.errors.password.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={loginForm.formState.isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-cricket-600 hover:bg-cricket-700 text-white text-sm font-bold disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={signupForm.handleSubmit(onSignup)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input
                type="text"
                {...signupForm.register('name')}
                className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                placeholder="Virat Fan"
              />
              {signupForm.formState.errors.name && (
                <p className="text-[11px] text-red-500 mt-1">{signupForm.formState.errors.name.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input
                type="email"
                {...signupForm.register('email')}
                className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                placeholder="you@example.com"
              />
              {signupForm.formState.errors.email && (
                <p className="text-[11px] text-red-500 mt-1">{signupForm.formState.errors.email.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Password</label>
              <input
                type="password"
                {...signupForm.register('password')}
                className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                placeholder="Min 6 characters"
              />
              {signupForm.formState.errors.password && (
                <p className="text-[11px] text-red-500 mt-1">{signupForm.formState.errors.password.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Confirm Password</label>
              <input
                type="password"
                {...signupForm.register('confirmPassword')}
                className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                placeholder="Repeat password"
              />
              {signupForm.formState.errors.confirmPassword && (
                <p className="text-[11px] text-red-500 mt-1">{signupForm.formState.errors.confirmPassword.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={signupForm.formState.isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-cricket-600 hover:bg-cricket-700 text-white text-sm font-bold disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {signupForm.formState.isSubmitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-navy-800 space-y-2 text-[11px] text-slate-500">
          <div className="font-semibold flex items-center gap-1 text-slate-600 dark:text-slate-300">
            <Shield className="h-3.5 w-3.5 text-accent-600" /> Demo Seeded Credentials:
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                loginForm.setValue('email', 'fan@krikbuzz.live');
                loginForm.setValue('password', 'Fan@123');
              }}
              className="px-2.5 py-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-cricket-100 font-medium"
            >
              Fill Fan Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                loginForm.setValue('email', 'admin@krikbuzz.live');
                loginForm.setValue('password', 'Admin@123');
              }}
              className="px-2.5 py-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-blue-100 font-medium"
            >
              Fill Admin Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
