// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import java.io.File;

/** Says what each file carries, one a line (test_carried.py). */
final class CarriedTest {
    public static void main(String[] files) { for (String f : files) System.out.println("[" + Carried.link(new File(f)) + "]"); }
}
