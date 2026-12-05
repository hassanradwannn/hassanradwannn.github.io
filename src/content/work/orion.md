---
title: "ORION"
summary: "Personal AI - Reimagined. A self-hosted assistant with real-time voice, shared memory and background tasks that continue across devices."
category: "PERSONAL AI / SYSTEMS"
role: "Creator and developer"
ownership: "Personal project built on Hermes Agent"
status: "Windows, Ubuntu and mobile"
technologies: ["Python", "FastAPI", "SQLite", "React", "TypeScript", "Moonshine", "Piper"]
order: 1
published: true
takeaway: "One assistant, across devices."
links: []
screenshots:
  - id: desktop-dashboard
    title: "Desktop dashboard"
    label: "Sample data"
    description: "Mission Control tracks an active milestone task alongside the conversation and Hub sidebar."
    caption: "Desktop dashboard — sample data."
    alt: "Mission Control tracks an active milestone task alongside the conversation and Hub sidebar."
    original: "/images/orion/desktop-dashboard.png"
    width: 1519
    height: 881
  - id: mobile-interface
    title: "Mobile interface"
    label: "Sample data"
    description: "Voice controls, Hub summary and Mission navigation on a phone."
    caption: "Mobile interface — sample data."
    alt: "Voice controls, Hub summary and Mission navigation on a phone."
    original: "/images/orion/mobile-interface.png"
    width: 410
    height: 820
  - id: notch-home
    title: "ORION Notch home"
    label: "Sample data"
    description: "The desktop companion at rest, with shortcuts to the conversation, projects and dashboard."
    caption: "ORION Notch home — sample data."
    alt: "The desktop companion at rest, with shortcuts to the conversation, projects and dashboard."
    original: "/images/orion/notch-home.png"
    width: 520
    height: 290
  - id: notch-conversation
    title: "ORION Notch conversation"
    label: "Sample data"
    description: "The shared conversation and file-attachment composer in the desktop companion."
    caption: "ORION Notch conversation — sample data."
    alt: "The shared conversation and file-attachment composer in the desktop companion."
    original: "/images/orion/notch-conversation.png"
    width: 520
    height: 400
  - id: notch-task-result
    title: "ORION Notch task result"
    label: "Sample data"
    description: "A completed milestone plan with a shortcut to the dashboard."
    caption: "ORION Notch task result — sample data."
    alt: "A completed milestone plan with a shortcut to the dashboard."
    original: "/images/orion/notch-task-result.png"
    width: 520
    height: 357
---

## One assistant, across devices

I built ORION around a question: what would a personal AI feel like if it could carry a conversation, operate the computer I meant, and finish work while I moved on? I can start a conversation on my Windows desktop, ask it to open an app on my Ubuntu laptop, then check the result on my phone.

The backend owns conversation, shared memory and task state. Each device owns its microphone, speakers and local controls. Simple actions such as lowering the volume can run locally without a model round trip. On supported devices, Moonshine handles transcription and Piper handles speech locally.

## Work that survives a reconnect

When I ask ORION to work through a document, the request becomes a tracked job. I can keep talking, answer a question from the worker, or return later to inspect the result in Mission Control. Stable task IDs let the dashboard reconnect to the original job; action and delivery receipts record what actually happened.

## ORION Notch

ORION Notch is the small desktop companion for the same assistant. It can sit as an island, collapse to a strip or stay hidden. I can expand it to continue a conversation, attach a file, answer a task question or inspect a result without opening the full dashboard. The Notch reflects the device’s voice state without taking ownership of the microphone.

## Designing for interruption

Partial transcripts and streamed replies make it possible to respond without waiting for the entire turn to finish. If I interrupt, the voice pipeline discards late audio from the old reply. Hiding the interface can leave an active conversation intact; putting the assistant to sleep ends it and returns microphone control to the configured wake policy.

## Research alongside the product

A standalone speech lab explores microphone latency and partial transcripts. Laya is a separate research track for narrow, local decisions; authorization, target checks and execution stay with deterministic code.
