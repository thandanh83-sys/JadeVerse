import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

function makeExpectation(actual, negated = false) {
  const check = (condition, message) => {
    const success = negated ? !condition : condition;
    assert.ok(success, message || (negated ? "Expected assertion not to match" : "Expected assertion to match"));
  };

  return {
    get not() {
      return makeExpectation(actual, !negated);
    },

    toBe(expected) {
      check(Object.is(actual, expected), `Expected ${String(actual)} ${negated ? "not " : ""}to be ${String(expected)}`);
    },

    toEqual(expected) {
      check(isDeepStrictEqual(actual, expected), "Expected values to be deeply equal");
    },

    toBeDefined() {
      check(actual !== undefined, "Expected value to be defined");
    },

    toBeUndefined() {
      check(actual === undefined, "Expected value to be undefined");
    },

    toBeNull() {
      check(actual === null, "Expected value to be null");
    },

    toBeTruthy() {
      check(Boolean(actual), "Expected value to be truthy");
    },

    toBeGreaterThan(expected) {
      check(actual > expected, `Expected ${actual} > ${expected}`);
    },

    toBeGreaterThanOrEqual(expected) {
      check(actual >= expected, `Expected ${actual} >= ${expected}`);
    },

    toBeLessThan(expected) {
      check(actual < expected, `Expected ${actual} < ${expected}`);
    },

    toBeLessThanOrEqual(expected) {
      check(actual <= expected, `Expected ${actual} <= ${expected}`);
    },

    toContain(expected) {
      const contains = typeof actual === "string"
        ? actual.includes(expected)
        : Array.isArray(actual) || actual instanceof Set
          ? actual.includes ? actual.includes(expected) : actual.has(expected)
          : false;
      check(contains, `Expected value to contain ${String(expected)}`);
    },

    toMatch(expected) {
      const matched = expected instanceof RegExp
        ? expected.test(String(actual))
        : String(actual).includes(String(expected));
      check(matched, `Expected value to match ${String(expected)}`);
    },

    toHaveProperty(path) {
      const keys = Array.isArray(path) ? path : String(path).split(".");
      let current = actual;
      let found = current !== null && current !== undefined;
      for (const key of keys) {
        if (current === null || current === undefined || !(key in Object(current))) {
          found = false;
          break;
        }
        current = current[key];
      }
      check(found, `Expected object to have property ${keys.join(".")}`);
    },

    toThrow(expected) {
      if (typeof actual !== "function") {
        assert.fail("toThrow expects a function");
      }
      let thrown = null;
      try {
        actual();
      } catch (error) {
        thrown = error;
      }
      let matches = thrown !== null;
      if (matches && expected instanceof RegExp) matches = expected.test(String(thrown.message));
      else if (matches && typeof expected === "string") matches = String(thrown.message).includes(expected);
      else if (matches && typeof expected === "function") matches = thrown instanceof expected;
      check(matches, thrown ? `Unexpected thrown error: ${thrown.message}` : "Expected function to throw");
    }
  };
}

export function expect(actual) {
  return makeExpectation(actual);
}
