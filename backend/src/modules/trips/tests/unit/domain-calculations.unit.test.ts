import { describe, expect, it } from 'vitest';
import { calculatePrice, doIntervalsOverlap } from '../../services/trips.service.js';
import { BadRequestError } from '../../../../shared/errors/app-error.js';

describe('domain rules: price and segment intervals', () => {
	describe('doIntervalsOverlap (правила перетину відрізків бронювання)', () => {
		describe('Конфлікт бронювань (повертає true — місце зайняте)', () => {
			it('при частковому перетині праворуч [1..3] та [2..4] (спільний перегін 2–3)', () => {
				// Arrange
				const existingBooking = { from: 1, to: 3 };
				const newSearch = { from: 2, to: 4 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(true);
			});

			it('при частковому перетині [2..4] та [1..3]', () => {
				// Arrange
				const existingBooking = { from: 2, to: 4 };
				const newSearch = { from: 1, to: 3 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(true);
			});

			it('коли існуючий квиток [1..5] повністю поглинає шуканий відрізок [2..4]', () => {
				// Arrange
				const existingBooking = { from: 1, to: 5 };
				const newSearch = { from: 2, to: 4 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(true);
			});

			it('при повному збігу станцій посадки та висадки [1..4] та [1..4]', () => {
				// Arrange
				const existingBooking = { from: 1, to: 4 };
				const newSearch = { from: 1, to: 4 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(true);
			});
		});

		describe('Відсутність конфлікту (повертає false — місце вільне)', () => {
			it('для суміжних відрізків [1..2] та [2..4], коли один пасажир виходить, а інший сідає', () => {
				// Arrange
				const existingBooking = { from: 1, to: 2 };
				const newSearch = { from: 2, to: 4 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(false);
			});

			it('для суміжних відрізків у іншому порядку [2..4] та [1..2]', () => {
				// Arrange
				const existingBooking = { from: 2, to: 4 };
				const newSearch = { from: 1, to: 2 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(false);
			});

			it('для незалежних відрізків, які не перетинаються [1..2] і [4..5]', () => {
				// Arrange
				const existingBooking = { from: 1, to: 2 };
				const newSearch = { from: 4, to: 5 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(false);
			});

			it('для незалежних відрізків, які не перетинаються (зворотній випадок) [4..5] та [1..2]', () => {
				// Arrange
				const existingBooking = { from: 4, to: 5 };
				const newSearch = { from: 1, to: 2 };

				// Act
				const isOccupied = doIntervalsOverlap(
					existingBooking.from,
					existingBooking.to,
					newSearch.from,
					newSearch.to,
				);

				// Assert
				expect(isOccupied).toBe(false);
			});
		});
	});

	describe('calculatePrice (розрахунок вартості квитка за сегмент)', () => {
		describe('Успішні розрахунки', () => {
			it('розраховує базову вартість для одного перегону без націнки (multiplier = 100)', () => {
				// Arrange
				const baseSegmentPrice = 10000; // 100 грн у копійках
				const multiplier = 100; // 1
				const fromStopOrder = 1;
				const toStopOrder = 2; // 1 перегін

				// Act
				const price = calculatePrice(baseSegmentPrice, multiplier, fromStopOrder, toStopOrder);

				// Assert
				expect(price).toBe(10000);
			});

			it('множить базову ціну на коефіцієнт типу вагона та кількість перегонів', () => {
				// Arrange
				const baseSegmentPrice = 15000;
				const multiplier = 120; //1.2
				const fromStopOrder = 1;
				const toStopOrder = 4;

				// Act
				const price = calculatePrice(baseSegmentPrice, multiplier, fromStopOrder, toStopOrder);

				// Assert
				// 15000 * 120 * 3 / 100 = 54000
				expect(price).toBe(54000);
			});

			it('округлює дробовий результат вгору на граничному значенні 0.5 і більше (Math.round)', () => {
				const baseSegmentPrice = 250;
				const multiplier = 101;
				const fromStopOrder = 1;
				const toStopOrder = 2;

				// Act
				const price = calculatePrice(baseSegmentPrice, multiplier, fromStopOrder, toStopOrder);

				// Assert
				expect(price).toBe(253);
			});

			it('округлює дробовий результат вниз, коли залишок менший за 0.5', () => {
				const baseSegmentPrice = 333;
				const multiplier = 101;

				// Act
				const price = calculatePrice(baseSegmentPrice, multiplier, 1, 2);

				// Assert
				expect(price).toBe(336);
			});
		});

		describe('Захист від нульової або від’ємної ціни (Guard Clauses)', () => {
			it('викидає BadRequestError, якщо базова ціна сегмента дорівнює 0 або від’ємна', () => {
				// Arrange
				const multiplier = 100;
				const fromStopOrder = 1;
				const toStopOrder = 2;

				// Act & Assert
				expect(() => calculatePrice(0, multiplier, fromStopOrder, toStopOrder)).toThrow(
					BadRequestError,
				);
				expect(() => calculatePrice(-500, multiplier, fromStopOrder, toStopOrder)).toThrow(
					BadRequestError,
				);
			});

			it('викидає BadRequestError, якщо множник вагона дорівнює 0 або від’ємний', () => {
				// Arrange
				const baseSegmentPrice = 10000;
				const fromStopOrder = 1;
				const toStopOrder = 2;

				// Act & Assert
				expect(() => calculatePrice(baseSegmentPrice, 0, fromStopOrder, toStopOrder)).toThrow(
					BadRequestError,
				);
				expect(() => calculatePrice(baseSegmentPrice, -120, fromStopOrder, toStopOrder)).toThrow(
					BadRequestError,
				);
			});

			it('викидає BadRequestError, якщо станції посадки та висадки збігаються (0 перегонів)', () => {
				// Arrange
				const baseSegmentPrice = 10000;
				const multiplier = 100;
				const sameStopOrder = 2;

				// Act & Assert
				expect(() =>
					calculatePrice(baseSegmentPrice, multiplier, sameStopOrder, sameStopOrder),
				).toThrow(BadRequestError);
			});

			it('викидає BadRequestError при зворотному порядку зупинок (від’ємна кількість перегонів)', () => {
				// Arrange
				const baseSegmentPrice = 10000;
				const multiplier = 100;
				const fromStopOrder = 4;
				const toStopOrder = 2;

				// Act & Assert
				expect(() =>
					calculatePrice(baseSegmentPrice, multiplier, fromStopOrder, toStopOrder),
				).toThrow(BadRequestError);
			});

			it('викидає BadRequestError, якщо занадто малі значення округлюються в 0', () => {
				// Arrange: 1 * 10 * 1 / 100 = 0.1 -> Math.round дає 0
				const baseSegmentPrice = 1;
				const multiplier = 10;
				const fromStopOrder = 1;
				const toStopOrder = 2;

				// Act & Assert
				expect(() =>
					calculatePrice(baseSegmentPrice, multiplier, fromStopOrder, toStopOrder),
				).toThrow('Calculated ticket price must be greater than zero');
			});
		});
	});
});
