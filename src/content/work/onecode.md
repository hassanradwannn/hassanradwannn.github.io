---
title: "OneCode"
indexTitle: "OneCode."
summary: "An open-source desktop workspace for project work with ChatGPT, Gemini and Claude. Conversations, local tools, parallel agents and a workbench for reviewing what changed."
category: "OPEN-SOURCE / DEVELOPER TOOLS"
role: "Developer"
ownership: "MIT-licensed fork"
attribution: "Forked from Chat on Steroids."
status: "Windows and Linux x64"
technologies: ["MCP", "Skills", "Parallel agents", "Tailscale"]
order: 1
published: true
takeaway: "Follow the task from conversation to changes."
links:
  - label: "OneCode on GitHub"
    url: "https://github.com/hassanradwannn/OneCode"
screenshots:
  - id: "workspace"
    title: "01 / Workspace"
    label: "OneCode interface with demo data"
    description: "Files, diffs, a terminal and previews sit alongside the conversation. The timeline records tool calls and changes. Parallel agents can split implementation, tests and documentation into assignments that can be reviewed and steered mid-run. Compact & Resume saves a handoff for a fresh chat."
    caption: "OneCode interface with demo data."
    alt: "OneCode workspace with a chat, tool timeline, task plan and parallel agents."
    original: "/images/onecode/01-onecode-workspace.png"
    preview: "/images/onecode/01-onecode-workspace-1bit.png"
    width: 1440
    height: 940
  - id: "models-and-providers"
    title: "02 / Model picker and providers"
    label: "OneCode interface with demo data"
    description: "Connect an existing ChatGPT, Gemini or Claude account and choose a model and reasoning level. OpenRouter is available as an opt-in API connection."
    caption: "OneCode interface with demo data."
    alt: "OneCode model picker and reasoning controls."
    original: "/images/onecode/02-onecode-model-picker.png"
    preview: "/images/onecode/02-onecode-model-picker-1bit.png"
    width: 1440
    height: 940
  - id: "permissions"
    title: "03 / Permissions"
    label: "OneCode interface with demo data"
    description: "Approve project folders and choose which local tools the AI can use to edit files and run tests. Model Context Protocol (MCP) integrations and reusable skills extend the workflow."
    caption: "OneCode interface with demo data."
    alt: "OneCode workspace permissions and approved project folders."
    original: "/images/onecode/03-onecode-permissions.png"
    preview: "/images/onecode/03-onecode-permissions-1bit.png"
    width: 1440
    height: 736
  - id: "remote"
    title: "04 / Remote"
    label: "OneCode interface with demo data"
    description: "Private access via Tailscale lets a phone check the same task or send a follow-up while OneCode and its host computer keep running."
    caption: "OneCode interface with demo data."
    alt: "OneCode Remote showing a project conversation on mobile."
    original: "/images/onecode/04-onecode-remote.png"
    preview: "/images/onecode/04-onecode-remote-1bit.png"
    width: 480
    height: 930
---

## The task is bigger than the chat

A coding task can span a conversation, a repository, a test runner, a browser tab and a handoff. I’m building OneCode to bring that work into one place and make the changes easier to inspect.

## Open source

Forked from Chat on Steroids. OneCode is MIT-licensed and available for Windows and Linux x64. [Upstream project](https://github.com/totec448-spec/chat-on-steroids).
