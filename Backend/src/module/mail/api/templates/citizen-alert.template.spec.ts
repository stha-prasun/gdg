import type { MailDisaster, MailSubscriber } from '../types/mail.types';
import { buildCitizenAlertEmail } from './citizen-alert.template';

const subscriber: MailSubscriber = {
  id: 's1',
  email: 'citizen@example.com',
  unsubscribeToken: 'token-1',
};

function buildDisaster(overrides: Partial<MailDisaster> = {}): MailDisaster {
  return {
    id: 'd1',
    title: 'Flood in Kathmandu',
    type: 'flood',
    country: 'Nepal',
    location: 'Kathmandu',
    eventDate: new Date('2026-12-01T00:00:00.000Z'),
    summary: 'Rivers are rising after heavy rain.',
    urgencyLevel: 'HIGH',
    sources: [
      {
        url: 'https://example.com/flood',
        domain: 'example.com',
        title: 'Flood report',
      },
    ],
    ...overrides,
  };
}

describe('buildCitizenAlertEmail', () => {
  it('renders the advice block, source, and disclaimer', () => {
    const email = buildCitizenAlertEmail(
      buildDisaster({
        safetyAdvice: {
          actions: [
            'Move to higher ground immediately.',
            'Avoid walking through floodwater.',
          ],
          pages: [6, 7],
          source: 'Nepal Disaster Safety & Response Guide',
        },
      }),
      subscriber,
    );

    expect(email.html).toContain('What to do now');
    expect(email.html).toContain('Move to higher ground immediately.');
    expect(email.html).toContain('Avoid walking through floodwater.');
    expect(email.html).toContain(
      'Source: Nepal Disaster Safety &amp; Response Guide, pp. 6-7.',
    );
    expect(email.html).toContain(
      'This is general guidance. Follow instructions from local authorities.',
    );
    expect(email.text).toContain('What to do now');
    expect(email.text).toContain('1. Move to higher ground immediately.');
    expect(email.text).toContain('2. Avoid walking through floodwater.');
    expect(email.text).toContain(
      'Source: Nepal Disaster Safety & Response Guide, pp. 6-7.',
    );
  });

  it('escapes advice in HTML but keeps plain text unescaped', () => {
    const email = buildCitizenAlertEmail(
      buildDisaster({
        safetyAdvice: {
          actions: ['Do not enter <script>alert(1)</script> areas.'],
          pages: [6],
          source: 'Guide & Notes',
        },
      }),
      subscriber,
    );

    expect(email.html).toContain(
      'Do not enter &lt;script&gt;alert(1)&lt;/script&gt; areas.',
    );
    expect(email.html).not.toContain('<script>alert(1)</script>');
    expect(email.html).toContain('Source: Guide &amp; Notes, p. 6.');
    expect(email.text).toContain(
      '1. Do not enter <script>alert(1)</script> areas.',
    );
  });

  it('omits the advice section when no advice is available', () => {
    const email = buildCitizenAlertEmail(buildDisaster(), subscriber);

    expect(email.html).not.toContain('What to do now');
    expect(email.text).not.toContain('What to do now');
    expect(email.html).not.toContain('This is general guidance.');
  });

  it('omits the advice section when the action list is empty', () => {
    const email = buildCitizenAlertEmail(
      buildDisaster({
        safetyAdvice: {
          actions: [],
          pages: [],
          source: 'Guide',
        },
      }),
      subscriber,
    );

    expect(email.html).not.toContain('What to do now');
    expect(email.text).not.toContain('What to do now');
  });
});
