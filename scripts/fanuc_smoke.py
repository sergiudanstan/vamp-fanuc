"""Exercise the FANUC Python binding using the browser demo obstacle."""
import numpy as np
import vamp


def main():
    robot, plan, settings, _ = vamp.configure_robot_and_planner_with_kwargs("lrmate200id", "rrtc")
    assert "lrmate200id" in vamp.robots
    assert robot.dimension() == 6

    start = [-0.85, 0, 0, 0, 0, 0]
    goal = [0.85, 0, 0, 0, 0, 0]
    env = vamp.Environment()
    assert robot.validate_motion(start, goal, env)
    env.add_sphere(vamp.Sphere([0.39, 0, 0.695], 0.085))
    assert robot.validate(start, env, True) and robot.validate(goal, env, True)
    assert not robot.validate_motion(start, goal, env)

    settings.range = 0.55
    settings.max_iterations = 5000
    settings.max_samples = 10000
    result = plan(start, goal, env, settings, robot.halton())
    path = result.path
    assert len(path) >= 2
    np.testing.assert_allclose(path[0], start)
    np.testing.assert_allclose(path[len(path) - 1], goal)
    assert path.validate(env)

    xyz = np.asarray(robot.eefk([0.0] * 6))[:3, 3]
    np.testing.assert_allclose(xyz, [0.465, 0.0, 0.695], atol=1e-6)
    print(f"{robot.dimension()} joints; tool0 at zero: {xyz}; direct motion blocked")
    print(f"RRT-Connect solved with {len(path)} waypoints and {result.iterations} iterations")
    print("All path segments validated")


if __name__ == "__main__":
    main()
