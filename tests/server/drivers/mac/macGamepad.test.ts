import { beforeEach, describe, expect, it, vi } from "vitest"

// koffi loads the real IOKit/CoreFoundation frameworks; stub it so the driver's
// initialisation paths can be exercised without a real HID device.
const state = vi.hoisted(() => ({ device: null as unknown }))

vi.mock("koffi", () => {
	const func = (signature: string) => {
		if (signature.includes("IOHIDUserDeviceCreate")) return () => state.device
		if (signature.includes("IOHIDUserDeviceHandleReport")) return () => 0
		if (signature.includes("CFDictionaryCreateMutable")) return () => ({})
		if (
			signature.includes("CFNumberCreate") ||
			signature.includes("CFDataCreate")
		) {
			return () => Buffer.alloc(0)
		}
		return () => undefined
	}
	return { default: { load: () => ({ func }) }, load: () => ({ func }) }
})

describe("MacGamepad health reporting", () => {
	beforeEach(() => {
		vi.resetModules()
	})

	it("stays silent on the HID bus when the device cannot be created", async () => {
		state.device = null
		const { MacGamepad } = await import("@/server/drivers/mac/gamepad.ts")

		const gamepad = new MacGamepad()

		expect(gamepad.isAvailable()).toBe(false)
		expect(() => gamepad.injectGamepadButton("a", true)).not.toThrow()
	})

	it("reports an actionable error when the device cannot be created", async () => {
		state.device = null
		const { MacGamepad } = await import("@/server/drivers/mac/gamepad.ts")

		const health = new MacGamepad().getHealth()

		expect(health.ok).toBe(false)
		expect(health.error).toContain("Input Monitoring")
	})

	it("reports healthy once the device exists", async () => {
		state.device = { handle: 1 }
		const { MacGamepad } = await import("@/server/drivers/mac/gamepad.ts")

		const gamepad = new MacGamepad()

		expect(gamepad.getHealth()).toEqual({ ok: true })
		expect(() => gamepad.injectGamepadButton("a", true)).not.toThrow()
		expect(() => gamepad.injectGamepadAxis("ls", 0.5, -0.5)).not.toThrow()
	})
})
