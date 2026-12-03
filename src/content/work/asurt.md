---
title: "ASURT CARLA · Formula Student Driverless Simulator"
indexTitle: "Simulation & Testing with ASURT"
summary: "I built ASURT CARLA, a Formula Student driverless testbed built on CARLA and ROS 2. It lets our team test perception, SLAM, planning, and control using simulated ZED stereo cameras and Velodyne LiDAR. We can run cone courses on FlatAsphalt and Silverstone Split, vary weather and tyre grip, and record ROS bags to replay and debug runs."
category: "RACING / SIMULATION"
role: "Simulator development lead"
ownership: "Simulation development with ASU Racing Team"
status: "Formula Student Driverless"
technologies: ["CARLA", "ROS 2", "ZED stereo", "Velodyne LiDAR", "ROS bags"]
order: 2
published: true
takeaway: "Test the driverless stack before track day."
links:
  - label: "Team simulator source"
    url: "https://github.com/ebrahimabdelghfar/Carla_ASU_Bridge"
  - label: "Related driver work"
    url: "https://github.com/hassanradwannn/Mesa-Dozen-Custom-WSL-driver-for-Carla"
screenshots:
  - id: "silverstone-preview"
    title: "01 / Silverstone development preview"
    label: "DEVELOPMENT PREVIEW"
    description: "The Formula Student car on wet Silverstone asphalt."
    caption: "Silverstone wet-road development preview."
    alt: "Development preview of a Formula Student car on wet Silverstone asphalt."
    original: "/images/asurt/01-silverstone-wet-road-preview.png"
    preview: "/images/asurt/01-silverstone-wet-road-preview-1bit.png"
    width: 1280
    height: 720
  - id: "silverstone-driving"
    title: "02 / Driving with telemetry"
    label: "RUNTIME CAPTURE"
    description: "Silverstone driving with live speed, steering and vehicle telemetry."
    caption: "Silverstone driving view."
    alt: "Formula Student car driving at Silverstone with a telemetry HUD."
    original: "/images/asurt/02-silverstone-driving-telemetry.png"
    preview: "/images/asurt/02-silverstone-driving-telemetry-1bit.png"
    width: 960
    height: 540
  - id: "zed-acceleration"
    title: "03 / Onboard ZED camera"
    label: "RUNTIME CAPTURE"
    description: "The onboard stereo-camera view down the blue-and-yellow cone corridor on the acceleration course."
    caption: "Acceleration course, onboard ZED view."
    alt: "Onboard camera view of blue and yellow cones along the acceleration course."
    original: "/images/asurt/03-acceleration-course-zed-camera.png"
    preview: "/images/asurt/03-acceleration-course-zed-camera-1bit.png"
    width: 1280
    height: 720
  - id: "silverstone-wet-runtime"
    title: "04 / Wet-road testing"
    label: "RUNTIME CAPTURE"
    description: "Standing water and wet asphalt at Silverstone Split."
    caption: "Silverstone Split wet-road runtime test."
    alt: "Formula Student car at Silverstone Split in wet-road conditions."
    original: "/images/asurt/04-silverstone-wet-road-runtime.png"
    preview: "/images/asurt/04-silverstone-wet-road-runtime-1bit.png"
    width: 800
    height: 450
---

## Test before track day

I lead simulator development with ASU Racing Team. ASURT CARLA connects a virtual Formula Student car to our ROS 2 modules, from perception and cone mapping through path planning and steering.

## A test-and-replay workflow

Change the course, weather or tyre grip, record the sensor streams as ROS bags, then replay a run to investigate where something went wrong.

## Foundations

The project builds on the team's [CARLA simulator and bridge](https://github.com/ebrahimabdelghfar/Carla_ASU_Bridge), credited to Ebrahim Abdelghfar, alongside CARLA and ROS 2. My [Mesa / Dozen driver work](https://github.com/hassanradwannn/Mesa-Dozen-Custom-WSL-driver-for-Carla) is a separate graphics-compatibility project.
