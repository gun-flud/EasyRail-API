import { z } from 'zod';

import { errorResponseSchema } from '../../../shared/schemas/error.schema.js';
import { carriageType, tierType, trainType } from '../../../db/schema.js';

const uuidSchema = z.string().uuidv7();

const stationPairSchema = z.object({
	fromStationId: uuidSchema,
	toStationId: uuidSchema,
});

const dateTimeSchema = z.union([z.string(), z.date()]);

export const getTripsSchema = {
	tags: ['trips'],
	summary: 'пошук рейсів на відрізку та даті',
	querystring: stationPairSchema.extend({
		date: z.string().date(),
	}),
    response: {
        200: z.array(
            z.object({
                tripId: uuidSchema,
                routeNumber: z.string(),
                routeName: z.string(),
                trainType: z.enum(trainType.enumValues),
                baseSegmentPrice: z.number().int(),
                delayMinutes: z.number().int(),
			    fromStation: z.string(),
		        toStation: z.string(),
		        segmentDeparture: dateTimeSchema,
		        segmentArrival: dateTimeSchema,
		        fromStopOrder: z.number().int(),
		        toStopOrder: z.number().int(),
		        carriageTypeId: uuidSchema,
			    carriageType: z.enum(carriageType.enumValues),
			    carriageTypePriceMultiplier: z.number().int(),
			    totalSeats: z.number().int(),
                durationMinutes: z.number().int(),
                priceForSegment: z.number().int(),
            }),
        ),
        400: errorResponseSchema
    },
};

export const getTripScheduleSchema = {
	tags: ['trips'],
	summary: 'розклад зупинок рейсу',
	params: z.object({ tripId: uuidSchema }),
    response: {
        200: z.array(
            z.object({
                stopId: uuidSchema,
                stopOrder: z.number().int(),
                stationId: uuidSchema,
                stationName: z.string(),
                city: z.string(),
                arrivalOffsetMinutes: z.number().int(),
                departureOffsetMinutes: z.number().int(),
                tripDepartureTime: dateTimeSchema,
                stopDurationMinutes: z.number().int(),
            }),
        ),
        404: errorResponseSchema,
    },
};

export const getTripAvailableSeatsSchema = {
	tags: ['trips'],
	summary: 'карта вільних місць у вагонах рейсу (Lazy Evaluation)',
	params: z.object({ tripId: uuidSchema }),
	querystring: stationPairSchema,
    response: {
		200: z.array(
			z.object({
				carriageId: uuidSchema,
				carriageNumber: z.number().int(),
				carriageType: z.string(),
				seatId: uuidSchema,
				seatNumber: z.number().int(),
				tierType: z.enum(tierType.enumValues),
				isSide: z.boolean(),
				isAvailable: z.boolean(),
				price: z.number().int(),
			}),
		),
		400: errorResponseSchema,
		404: errorResponseSchema,
	},
};

export type GetTripsQuery = z.infer<typeof getTripsSchema.querystring>;
export type GetTripAvailableSeatsQuery = z.infer<typeof getTripAvailableSeatsSchema.querystring>;