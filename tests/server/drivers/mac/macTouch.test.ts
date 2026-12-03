import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const posts = vi.hoisted(() => ({
	mouse: vi.fn(),
	scroll: vi.fn(),
	key: vi.fn(),
}))

vi.mock("@imxade/inject/mac", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@imxade/inject/mac")>()
	return {
		...actual,
		postMouseEvent: (...args: unknown[]) => posts.mouse(...args),
		postScrollEvent: (...args: unknown[]) => posts.scroll(...args),
		postKeyEvent: (...args: unknown[]) => posts.key(...args),
	}
})

import {
	kCGHIDEventTap,
	kCGEventLeftMouseDown,
	kCGEventLeftMouseDragged,
	kCGEventLeftMouseUp,
	kCGMouseButtonLeft,
} from "@/server/drivers/mac/constants.ts"
import { MacTouch } from "@/server/drivers/mac/touch.ts"

describe("MacTouch stale contacts", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(0))
		posts.mouse.mockClear()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("starts a fresh gesture when the previous one never sent its up events", () => {
		const touch = new MacTouch()

		// Two-finger gesture, then the client disappears before the "up" events.
		touch.injectTouch([
			{ id: 1, x: 10, y: 10, state: "down" },
			{ id: 2, x: 60, y: 60, state: "down" },
		])
		posts.mouse.mockClear()

		vi.setSystemTime(new Date(5_000))
		touch.injectTouch([{ id: 3, x: 100, y: 120, state: "down" }])

		expect(posts.mouse).toHaveBeenCalledWith(
			kCGHIDEventTap,
			kCGEventLeftMouseDown,
			100,
			120,
			kCGMouseButtonLeft,
		)
	})

	it("treats the next move as a single-finger drag again", () => {
		const touch = new MacTouch()

		touch.injectTouch([
			{ id: 1, x: 10, y: 10, state: "down" },
			{ id: 2, x: 60, y: 60, state: "down" },
		])
		vi.setSystemTime(new Date(5_000))
		touch.injectTouch([{ id: 3, x: 100, y: 120, state: "down" }])
		posts.mouse.mockClear()

		touch.injectTouch([{ id: 3, x: 130, y: 140, state: "move" }])

		expect(posts.mouse).toHaveBeenCalledWith(
			kCGHIDEventTap,
			kCGEventLeftMouseDragged,
			130,
			140,
			kCGMouseButtonLeft,
		)
	})

	it("keeps a held finger pressed while the user pauses", () => {
		const touch = new MacTouch()

		touch.injectTouch([{ id: 1, x: 10, y: 10, state: "down" }])
		posts.mouse.mockClear()

		vi.setSystemTime(new Date(5_000))
		touch.injectTouch([{ id: 1, x: 10, y: 10, state: "move" }])

		expect(posts.mouse).not.toHaveBeenCalledWith(
			kCGHIDEventTap,
			kCGEventLeftMouseUp,
			expect.anything(),
			expect.anything(),
			kCGMouseButtonLeft,
		)
	})

	it("releases a held single-finger press when it is dropped as stale", () => {
		const touch = new MacTouch()

		touch.injectTouch([{ id: 1, x: 10, y: 10, state: "down" }])
		posts.mouse.mockClear()

		vi.setSystemTime(new Date(5_000))
		touch.injectTouch([{ id: 2, x: 200, y: 200, state: "down" }])

		expect(posts.mouse).toHaveBeenCalledWith(
			kCGHIDEventTap,
			kCGEventLeftMouseUp,
			10,
			10,
			kCGMouseButtonLeft,
		)
	})
})
