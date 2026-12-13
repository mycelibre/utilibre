import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('kernel_reboot',Path(__file__).with_name('kernel-reboot.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class BootIdentityTests(unittest.TestCase):
 def test_same_boot_cannot_claim_activation(self):
  with self.assertRaises(AssertionError):module.verify_boot_identity({'targetKernel':'new','oldBootId':'a'},'new','a')
 def test_rollback_boot_cannot_claim_fixed_kernel(self):
  with self.assertRaises(AssertionError):module.verify_boot_identity({'targetKernel':'new','oldBootId':'a'},'old','b')
 def test_expected_new_boot_is_accepted(self):
  module.verify_boot_identity({'targetKernel':'new','oldBootId':'a'},'new','b')
if __name__=='__main__':unittest.main()
