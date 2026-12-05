import { z } from 'zod';

export const disasterTypeSchema = z.enum([
  'earthquake',
  'flood',
  'cyclone',
  'storm',
  'landslide',
  'wildfire',
  'heatwave',
  'cold_wave',
  'drought',
  'avalanche',
  'glacial_lake_outburst',
  'tsunami',
  'volcanic_eruption',
  'lightning',
  'other_natural',
]);

export const reportTypeSchema = z.enum([
  'new_event',
  'follow_up',
  'retrospective',
  'forecast_or_risk',
  'other',
]);

export const countrySchema = z.enum(['Nepal', 'India', 'China']);

export const extractedEventSchema = z.object({
  title: z.string().describe('Short factual headline of the disaster event'),
  is_natural_disaster: z
    .boolean()
    .describe(
      'True ONLY for natural disasters. False for industrial accidents, building or warehouse fires, explosions, traffic or air crashes, terrorism, conflict, or any human-caused incident.',
    ),
  type: disasterTypeSchema.describe('Type of natural disaster'),
  country: countrySchema.describe('Country where the disaster occurred'),
  location: z
    .string()
    .describe('Most specific place mentioned (district/state/province)'),
  event_date: z
    .string()
    .nullable()
    .describe(
      "YYYY-MM-DD on which the disaster itself OCCURRED (NOT the article date). Resolve words like 'Wednesday' or 'yesterday' using today's date. null if the sources do not make it clear.",
    ),
  report_type: reportTypeSchema.describe(
    'new_event = the disaster itself just happened. follow_up = updated death toll, rescue, identification, recovery, funding, investigation or politics about an EARLIER disaster. retrospective = anniversary or look-back. forecast_or_risk = warnings, protests, preparedness, risk assessments.',
  ),
  summary: z
    .string()
    .describe('2-3 sentence factual summary incl. casualties/damage if stated'),
  source_ids: z
    .array(z.number().int())
    .describe('Ids of the numbered sources that report this event'),
});

export const extractionResultSchema = z.object({
  events: z.array(extractedEventSchema),
});

export type ExtractedEvent = z.infer<typeof extractedEventSchema>;
export type ExtractionResult = z.infer<typeof extractionResultSchema>;
export type DisasterTypeValue = z.infer<typeof disasterTypeSchema>;
export type ReportTypeValue = z.infer<typeof reportTypeSchema>;
