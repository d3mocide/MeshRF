// Batch helper for rf-engine's coverage engine (core/coverage.py).
//
// Evaluates NTIA ITM point-to-point at several distances along one ray in a
// single call, so Python makes one foreign call per ray (with the GIL
// released) instead of one per output point.
#include <cmath>
#include <vector>
#include "itm.h"

extern "C" int meshrf_itm_ray(
    const double* z, int n_steps, double step_m,       // ray terrain, z[0] = TX ground
    const int* out_k, int n_out, int first_nan,        // terrain index of each output point
    double h_tx, double h_rx, int climate, double n_0, double f_mhz, int pol,
    double epsilon, double sigma, int mdvar, double time, double location, double situation,
    double* out_db)                                     // n_out losses (dB), NaN if not computed
{
    std::vector<double> pfl(n_steps + 2);
    pfl[1] = step_m;
    for (int i = 0; i < n_steps; i++) pfl[i + 2] = z[i];
    double a_db = 0.0;
    long warnings = 0;
    int computed = 0;
    for (int j = 0; j < n_out; j++) {
        const int k = out_k[j];
        if (k >= first_nan || k >= n_steps || k < 1) { out_db[j] = NAN; continue; }
        pfl[0] = k;  // PFL: number of intervals; ITM reads pfl[2 .. k+2]
        const int rc = ITM_P2P_TLS(h_tx, h_rx, pfl.data(), climate, n_0, f_mhz, pol, epsilon, sigma,
                                   mdvar, time, location, situation, &a_db, &warnings);
        out_db[j] = (rc == 0 || rc == 1) ? a_db : NAN;
        computed++;
    }
    return computed;
}
