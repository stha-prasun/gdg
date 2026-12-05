import { Logger } from '@nestjs/common';
import {
  BBOX,
  type Country,
  MAX_AGE_DAYS,
  USGS_ENDPOINT,
} from '../../constants/disaster.constants';
import type { Quake } from '../types';

const logger = new Logger('UsgsClient');

interface UsgsFeature {
  properties?: {
    mag?: number | null;
    place?: string;
    time?: number;
    url?: string;
  };
}

interface UsgsResponse {
  features?: UsgsFeature[];
}

export async function usgsQuakes(
  country: Country,
  days = MAX_AGE_DAYS + 2,
  minMagnitude = 4.5,
): Promise<Quake[]> {
  const [minLatitude, maxLatitude, minLongitude, maxLongitude] = BBOX[country];
  const startTime = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const params = new URLSearchParams({
    format: 'geojson',
    starttime: startTime,
    minmagnitude: String(minMagnitude),
    minlatitude: String(minLatitude),
    maxlatitude: String(maxLatitude),
    minlongitude: String(minLongitude),
    maxlongitude: String(maxLongitude),
    orderby: 'time',
  });

  try {
    const response = await fetch(`${USGS_ENDPOINT}?${params.toString()}`, {
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(`USGS responded with status ${response.status}`);
    }

    const data = (await response.json()) as UsgsResponse;
    const features = data.features ?? [];

    return features.map((feature) => {
      const properties = feature.properties ?? {};

      return {
        mag: typeof properties.mag === 'number' ? properties.mag : null,
        place: typeof properties.place === 'string' ? properties.place : '',
        time: new Date(
          typeof properties.time === 'number' ? properties.time : Date.now(),
        ),
        url: typeof properties.url === 'string' ? properties.url : '',
      };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    logger.warn(`USGS lookup failed for ${country}: ${message}`);

    return [];
  }
}
