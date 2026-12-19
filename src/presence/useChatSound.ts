import { useEffect, useRef, useState } from 'react'

const preference = 'ezx-inbox-sound'

export function useChatSound() {
  const [enabled, setEnabled] = useState(() => localStorage.getItem(preference) === 'on')
  const audio = useRef<AudioContext | null>(null)

  function unlock() {
    audio.current ??= new AudioContext()
    void audio.current.resume()
  }

  useEffect(() => {
    if (!enabled) return
    // Browsers require a user gesture to enable playback after a reload.
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      void audio.current?.close()
      audio.current = null
    }
  }, [enabled])

  function play() {
    const context = audio.current
    if (!context) return
    const tone = context.createOscillator()
    const gain = context.createGain()
    const now = context.currentTime
    tone.frequency.setValueAtTime(660, now)
    tone.frequency.setValueAtTime(880, now + 0.1)
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.08, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
    tone.connect(gain).connect(context.destination)
    tone.start(now)
    tone.stop(now + 0.46)
  }

  function toggle() {
    if (!enabled) {
      unlock()
      play()
    }
    localStorage.setItem(preference, enabled ? 'off' : 'on')
    setEnabled(!enabled)
  }

  return { enabled, toggle, play }
}
