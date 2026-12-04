'use client';

import { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const ADDRESS = 'devs@polymatica.com';

export function RequestForm() {
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const work = String(data.get('work') ?? '').trim();
    const lines = [`Name: ${name}`, `Email: ${email}`];
    if (work) lines.push(`What I work on: ${work}`);
    const href = `mailto:${ADDRESS}?subject=${encodeURIComponent('Request a build')}&body=${encodeURIComponent(lines.join('\n'))}`;
    window.location.href = href;
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-lg space-y-5">
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" autoComplete="name" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="work">What you work on</Label>
        <Input id="work" name="work" />
      </div>
      <Button type="submit" size="lg" className="rounded-full text-base">
        Request a build
      </Button>
    </form>
  );
}
